package com.fastwork.expense.receipt;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parse heuristik teks OCR struk menjadi nominal, tanggal, dan nama merchant. Murni (tanpa I/O)
 * agar mudah di-unit-test. Format angka mengikuti struk Indonesia (titik = ribuan, koma = desimal)
 * dengan toleransi format Inggris.
 */
final class ReceiptParser {

    record Extracted(Long amount, LocalDate date, String merchant, int confidence) {}

    static final long MAX_AMOUNT = 999_999_999_999L;

    private static final Pattern TOTAL_STRICT =
            Pattern.compile(
                    "(total|jumlah|grand\\s*total|amount\\s*due|netto|nett?)",
                    Pattern.CASE_INSENSITIVE);
    private static final Pattern TOTAL_LOOSE =
            Pattern.compile(
                    "(total|jumlah|grand\\s*total|amount\\s*due|netto|nett?|tunai|cash|bayar|payment|paid)",
                    Pattern.CASE_INSENSITIVE);
    private static final Pattern EXCLUDE_KEYWORD =
            Pattern.compile(
                    "(kembali|change|diskon|discount|promo|ppn|vat|tax|saldo|balance|serah)",
                    Pattern.CASE_INSENSITIVE);
    private static final Pattern SECTION_KEYWORD =
            Pattern.compile(
                    "(rincian|detail|keterangan|item|qty|telp|tlp|^hp|^no\\.?\\s*struk|fax|wc:|tunai\\b.*\\()",
                    Pattern.CASE_INSENSITIVE);
    private static final Pattern CURRENCY_MARK =
            Pattern.compile("(rp|idr|rub)", Pattern.CASE_INSENSITIVE);
    private static final Pattern TOKEN =
            Pattern.compile(
                    "(?<![\\dA-Za-z])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?![\\dA-Za-z])");
    private static final Pattern ISO_DATE = Pattern.compile("(\\d{4})-(\\d{1,2})-(\\d{1,2})");
    private static final Pattern NUM_DATE =
            Pattern.compile("(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{2,4})");
    private static final Pattern NAME_DATE =
            Pattern.compile("(\\d{1,2})\\s+([A-Za-z]{3,9})\\.?\\s+(\\d{4})");

    private static final Map<String, Integer> MONTHS = months();

    private ReceiptParser() {}

    private static Map<String, Integer> months() {
        Map<String, Integer> map = new HashMap<>();
        String[][] names = {
            {"jan", "january"}, {"feb", "february"}, {"mar", "march"}, {"apr", "april"},
            {"mei", "may"}, {"jun", "june"}, {"jul", "july"}, {"agu", "august"},
            {"sep", "september"}, {"okt", "october"}, {"nov", "november"}, {"des", "december"},
        };
        for (int i = 0; i < names.length; i++) {
            for (String alias : names[i]) {
                map.put(alias, i + 1);
            }
        }
        map.put("aug", 8);
        map.put("oct", 10);
        map.put("dec", 12);
        return Map.copyOf(map);
    }

    static Extracted parse(String ocrText) {
        if (ocrText == null || ocrText.isBlank()) {
            return new Extracted(null, null, null, 0);
        }
        List<String> lines = new ArrayList<>();
        for (String raw : ocrText.split("\\R")) {
            String line = raw.trim();
            if (!line.isEmpty()) {
                lines.add(line);
            }
        }
        if (lines.isEmpty()) {
            return new Extracted(null, null, null, 0);
        }

        Long strictAmount = null;
        Long looseAmount = null;
        Long fallbackAmount = null;
        boolean carryStrict = false;
        boolean carryLoose = false;
        for (String line : lines) {
            boolean excluded = EXCLUDE_KEYWORD.matcher(line).find();
            boolean baseStrict = !excluded && TOTAL_STRICT.matcher(line).find();
            boolean baseLoose = !excluded && !baseStrict && TOTAL_LOOSE.matcher(line).find();
            boolean strict = baseStrict || carryStrict;
            boolean loose = !strict && (baseLoose || carryLoose);
            carryStrict = false;
            carryLoose = false;
            boolean hasCurrency = CURRENCY_MARK.matcher(line).find();
            boolean found = false;
            Matcher matcher = TOKEN.matcher(line.replaceAll("[,][-]\\s*$", ""));
            while (matcher.find()) {
                Long value = toRupiah(matcher.group(1));
                if (value == null) {
                    continue;
                }
                found = true;
                if (strict) {
                    strictAmount = max(strictAmount, value);
                } else if (loose) {
                    looseAmount = max(looseAmount, value);
                } else if (!excluded && (hasCurrency || hasGrouping(matcher.group(1)))) {
                    fallbackAmount = max(fallbackAmount, value);
                }
            }
            if (!found && !excluded) {
                if (baseStrict) {
                    carryStrict = true;
                } else if (baseLoose) {
                    carryLoose = true;
                }
            }
        }

        Long amount;
        int amountConfidence;
        if (strictAmount != null) {
            amount = strictAmount;
            amountConfidence = 40;
        } else if (looseAmount != null) {
            amount = looseAmount;
            amountConfidence = 30;
        } else if (fallbackAmount != null) {
            amount = fallbackAmount;
            amountConfidence = 15;
        } else {
            amount = null;
            amountConfidence = 0;
        }
        boolean fromKeyword = amountConfidence >= 30;

        LocalDate date = findDate(lines);
        String merchant = findMerchant(lines);

        int confidence = 0;
        if (amount != null) {
            confidence += amountConfidence;
        }
        if (date != null) {
            confidence += 20;
        }
        if (merchant != null) {
            confidence += 20;
        }
        if (lines.size() >= 5) {
            confidence += 20;
        }
        if (amount != null && !fromKeyword) {
            confidence = Math.min(confidence, 55);
        }

        return new Extracted(amount, date, merchant, Math.min(confidence, 100));
    }

    private static Long max(Long current, long candidate) {
        return current == null || candidate > current ? Long.valueOf(candidate) : current;
    }

    private static boolean hasGrouping(String token) {
        return token.contains(".") || token.contains(",");
    }

    /** "1.234.567" → 1234567; "45.000,50" → 45000; "1,234.56" (en) → 1235; "45000" → 45000. */
    private static Long toRupiah(String token) {
        long value;
        try {
            if (Pattern.matches("\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?", token)) {
                value = Long.parseLong(token.split(",")[0].replace(".", ""));
            } else if (Pattern.matches("\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?", token)) {
                value = Long.parseLong(token.split("\\.")[0].replace(",", ""));
            } else {
                double d = Double.parseDouble(token.replace(',', '.'));
                if (!Double.isFinite(d)) {
                    return null;
                }
                value = Math.round(d);
            }
        } catch (NumberFormatException ex) {
            return null;
        }
        if (value < 1 || value > MAX_AMOUNT) {
            return null;
        }
        return Long.valueOf(value);
    }

    private static LocalDate findDate(List<String> lines) {
        LocalDate today = LocalDate.now();
        for (String line : lines) {
            Matcher iso = ISO_DATE.matcher(line);
            if (iso.find()) {
                LocalDate parsed =
                        safeDate(
                                parseInt(iso.group(1)),
                                parseInt(iso.group(2)),
                                parseInt(iso.group(3)));
                if (valid(parsed, today)) {
                    return parsed;
                }
            }
            Matcher num = NUM_DATE.matcher(line);
            if (num.find()) {
                int a = parseInt(num.group(1));
                int b = parseInt(num.group(2));
                int y = parseInt(num.group(3));
                if (y < 100) {
                    y += 2000;
                }
                int day = a;
                int month = b;
                if (month > 12 && day <= 12) {
                    month = day;
                    day = b;
                }
                LocalDate parsed = safeDate(y, month, day);
                if (valid(parsed, today)) {
                    return parsed;
                }
            }
            Matcher name = NAME_DATE.matcher(line);
            if (name.find()) {
                Integer month = MONTHS.get(name.group(2).toLowerCase());
                if (month != null) {
                    LocalDate parsed =
                            safeDate(parseInt(name.group(3)), month, parseInt(name.group(1)));
                    if (valid(parsed, today)) {
                        return parsed;
                    }
                }
            }
        }
        return null;
    }

    private static boolean valid(LocalDate date, LocalDate today) {
        return date != null
                && !date.isBefore(LocalDate.of(2000, 1, 1))
                && !date.isAfter(today.plusDays(1));
    }

    private static LocalDate safeDate(int year, int month, int day) {
        if (month < 1 || month > 12 || day < 1 || day > 31) {
            return null;
        }
        try {
            return LocalDate.of(year, month, day);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private static int parseInt(String digits) {
        try {
            return Integer.parseInt(digits);
        } catch (NumberFormatException ex) {
            return -1;
        }
    }

    private static String findMerchant(List<String> lines) {
        for (String line : lines) {
            String letters = line.replaceAll("[^A-Za-z]", "");
            if (letters.length() < 3) {
                continue;
            }
            if (TOTAL_STRICT.matcher(line).find()
                    || EXCLUDE_KEYWORD.matcher(line).find()
                    || SECTION_KEYWORD.matcher(line).find()) {
                continue;
            }
            if (CURRENCY_MARK.matcher(line).find() && TOKEN.matcher(line).find()) {
                continue;
            }
            String cleaned = line.replaceAll("\\s+", " ").trim();
            if (cleaned.length() > 60) {
                cleaned = cleaned.substring(0, 60).trim();
            }
            return cleaned;
        }
        return null;
    }
}
