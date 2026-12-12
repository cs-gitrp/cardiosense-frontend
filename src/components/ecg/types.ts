/**
 * Public types for the ECG viewer.
 *
 * `EcgData` and `Attribution` are the input contract. Everything else in this
 * folder derives from them.
 */

export interface EcgData {
  /** Sampling rate in Hz (samples per second). */
  fs: number;
  /** Lead names, one per column of `signal`. Any subset or order, matched by name. */
  leads: string[];
  /** [time][lead] in millivolts. `null` means the sample is missing. */
  signal: (number | null)[][];
}

export interface Attribution {
  /** Lead name, matched the same way as `EcgData.leads`. */
  lead: string;
  /** Same length as `signal`, values >= 0, any scale. */
  values: number[];
}

/** Paper speed in mm/s. */
export type PaperSpeed = 25 | 50;
/** Gain in mm/mV. */
export type Gain = 5 | 10 | 20;
/** Paper layouts. */
export type EcgLayout = "3x4" | "12x1" | "single";
export type EcgTheme = "light" | "dark";
export type EcgTool = "pan" | "measure";

/** A point on the paper, in millimetres from the paper's top-left corner. */
export interface PaperPoint {
  xMm: number;
  yMm: number;
}

/** Methods exposed through a ref on `<EcgViewer>`. */
export interface EcgViewerHandle {
  /** The current view (paper, traces, calipers) as a PNG at 2x the on-screen CSS size. */
  exportPng(): Promise<Blob>;
  /** Back to the fitted zoom and the start of the record. */
  resetView(): void;
}
