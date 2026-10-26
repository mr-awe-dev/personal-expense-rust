package com.fastwork.expense.receipt;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

class ReceiptParserTest {

    @Test
    void emptyTextYieldsNothing() {
        ReceiptParser.Extracted e = ReceiptParser.parse("");
        assertThat(e.amount()).isNull();
        assertThat(e.date()).isNull();
        assertThat(e.merchant()).isNull();
        assertThat(e.confidence()).isZero();
        assertThat(ReceiptParser.parse(null).amount()).isNull();
    }

    @Test
    void totalKeywordDrivesAmount() {
        ReceiptParser.Extracted e =
                ReceiptParser.parse(
                        """
                        WARUNG KOPI NUSANTARA
                        Jalan Melati 12
                        24/10/2026  14:32
                        Kopi Susu 18.000
                        Roti Bakar 27.000
                        TOTAL
                        Rp 45.000
                        """);
        assertThat(e.amount()).isEqualTo(45000L);
        assertThat(e.date()).isEqualTo(LocalDate.of(2026, 10, 24));
        assertThat(e.merchant()).isEqualTo("WARUNG KOPI NUSANTARA");
        assertThat(e.confidence()).isGreaterThanOrEqualTo(60);
    }

    @Test
    void jumlahKeywordIndonesian() {
        ReceiptParser.Extracted e = ReceiptParser.parse("JUMLAH 120.500,-\nTUNAI 120.500,-");
        assertThat(e.amount()).isEqualTo(120500L);
    }

    @Test
    void changeLineIsExcluded() {
        ReceiptParser.Extracted e =
                ReceiptParser.parse(
                        """
                        TOKO ABC
                        TOTAL 45.000
                        TUNAI 100.000
                        KEMBALI 55.000
                        """);
        assertThat(e.amount()).isEqualTo(45000L);
    }

    @Test
    void fallbackUsesGroupedNumberAndCapsConfidence() {
        ReceiptParser.Extracted e =
                ReceiptParser.parse(
                        """
                        Minimarket Sejahtera
                        Belanja bulanan
                        1.200.000
                        """);
        assertThat(e.amount()).isEqualTo(1200000L);
        assertThat(e.confidence()).isLessThanOrEqualTo(55);
    }

    @Test
    void plainDigitsWithoutCurrencyAreIgnoredInFallback() {
        ReceiptParser.Extracted e = ReceiptParser.parse("No. Struk 83720191\nTerima kasih");
        assertThat(e.amount()).isNull();
    }

    @Test
    void amountClampedToMax() {
        ReceiptParser.Extracted e = ReceiptParser.parse("TOTAL 999.999.999.999.999");
        assertThat(e.amount()).isNull();
    }

    @Test
    void englishGroupingSupported() {
        ReceiptParser.Extracted e = ReceiptParser.parse("TOTAL AMOUNT DUE 1,234.56");
        assertThat(e.amount()).isEqualTo(1234L);
    }

    @Test
    void isoDateSupported() {
        assertThat(ReceiptParser.parse("2026-10-24\nTOTAL 5.000").date())
                .isEqualTo(LocalDate.of(2026, 10, 24));
    }

    @Test
    void monthNameDateSupported() {
        assertThat(ReceiptParser.parse("24 Okt 2026\nTOTAL 5.000").date())
                .isEqualTo(LocalDate.of(2026, 10, 24));
        assertThat(ReceiptParser.parse("5 Mei 2026\nTOTAL 5.000").date())
                .isEqualTo(LocalDate.of(2026, 5, 5));
    }

    @Test
    void twoDigitYearBecomesTwoThousands() {
        assertThat(ReceiptParser.parse("24/10/26\nTOTAL 5.000").date())
                .isEqualTo(LocalDate.of(2026, 10, 24));
    }

    @Test
    void swappedDateWhenSecondImpossible() {
        assertThat(ReceiptParser.parse("10/25/2026\nTOTAL 5.000").date())
                .isEqualTo(LocalDate.of(2026, 10, 25));
    }

    @Test
    void futureDateRejected() {
        LocalDate far = LocalDate.now().plusYears(2);
        String line =
                String.format(
                        "%02d/%02d/%d", far.getDayOfMonth(), far.getMonthValue(), far.getYear());
        assertThat(ReceiptParser.parse(line + "\nTOTAL 5.000").date()).isNull();
    }

    @Test
    void merchantSkipsNumericAndKeywordLines() {
        ReceiptParser.Extracted e =
                ReceiptParser.parse(
                        """
                        021 555 1234
                        RINCIAN BELANJA
                        Supermarket Berkah Jaya
                        TOTAL 10.000
                        """);
        assertThat(e.merchant()).isEqualTo("Supermarket Berkah Jaya");
    }

    @Test
    void confidenceSumsUpToHundred() {
        ReceiptParser.Extracted e =
                ReceiptParser.parse(
                        """
                        MERCHANT UJI SATU
                        Jl. Test No. 1
                        24/10/2026
                        Item A 1.000
                        Item B 2.000
                        TOTAL 3.000
                        """);
        assertThat(e.confidence()).isEqualTo(100);
    }
}
