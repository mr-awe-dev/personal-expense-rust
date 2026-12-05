//! The Rust port of `web/src/lib/`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

/// Port of `normalizeSeries` (`web/src/lib/series.ts:73`).
pub fn normalize_series(values: Vec<f64>) -> Result<Vec<f64>, String> {
    if values.is_empty() {
        return Ok(Vec::new());
    }

    let mut min = f64::INFINITY;
    let mut max = f64::NEG_INFINITY;
    for &value in &values {
        if value < min {
            min = value;
        }
        if value > max {
            max = value;
        }
    }

    if max == min {
        return Ok(vec![0.5; values.len()]);
    }

    Ok(values
        .iter()
        .map(|&value| (value - min) / (max - min))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::normalize_series;

    #[test]
    fn empty_stays_empty() {
        assert_eq!(normalize_series(vec![]).unwrap(), Vec::<f64>::new());
    }

    #[test]
    fn single_value_is_midpoint() {
        assert_eq!(normalize_series(vec![42.0]).unwrap(), vec![0.5]);
    }

    #[test]
    fn flat_series_is_midpoint() {
        assert_eq!(
            normalize_series(vec![7.0, 7.0, 7.0]).unwrap(),
            vec![0.5, 0.5, 0.5]
        );
    }

    #[test]
    fn scales_min_to_zero_and_max_to_one() {
        assert_eq!(normalize_series(vec![-1.0, 42.0]).unwrap(), vec![0.0, 1.0]);
    }

    #[test]
    fn nan_does_not_disturb_bounds() {
        assert_eq!(
            normalize_series(vec![0.0, f64::NAN]).unwrap(),
            vec![0.5, 0.5]
        );
    }
}
