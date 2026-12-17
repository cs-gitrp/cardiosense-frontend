import type { PlayParams } from "./generator";
import type { LightBundle, StatementReading } from "./model";

export type ReaderRequest =
  | { type: "load"; base: string }
  | { type: "read"; id: number; params: PlayParams };

export type ReaderReply =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; bundle: LightBundle; loadMs: number; fetchMs: number; backend: "wasm" | "webgpu" }
  | { type: "reading"; id: number; params: PlayParams; statements: StatementReading[]; ms: number }
  | { type: "error"; id?: number; message: string };
