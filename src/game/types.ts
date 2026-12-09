export type LineStyle = "normal" | "dim" | "amber" | "err" | "cyan" | "inv" | "ascii";

export interface Line {
  text: string;
  style: LineStyle;
  /** key into the optional image assets (rendered above the text) */
  image?: string;
}

export type FsNode = string | { [name: string]: FsNode };
export type Dir = { [name: string]: FsNode };

export interface Proc {
  pid: number;
  user: string;
  cpu: number;
  cmd: string;
}

export interface HostDef {
  fs: Dir;
  /** hosts reachable with ssh from here */
  ssh?: string[];
  /** ssh attempts that are refused, with the message */
  deny?: Record<string, string>;
  /** login password (a puzzle answer planted somewhere in the world) */
  password?: string;
  /** gated by the signature-matching breach puzzle instead of a password */
  breach?: Breach;
  /** shown in the welcome banner */
  lastLogin?: string;
  procs?: Proc[];
}

/** Mastermind-style puzzle: pick the right word among same-length decoys, feedback is "likeness" (matching positions). */
export interface Breach {
  answer: string;
  words: string[];
  tries: number;
}

export interface NetNode {
  id: string;
  x: number;
  y: number;
  lock?: boolean;
  /** not drawn until revealed by `scan` */
  hidden?: boolean;
}

export interface NetDef {
  nodes: NetNode[];
  edges: [string, string][];
}

export type Special = "typer" | "release";

export interface MissionCtx {
  out(text: string, style?: LineStyle, image?: string): void;
  done(id: string): void;
  heat(n: number): void;
  host(): HostDef;
  hostName(): string;
  cwd(): string[];
  readFile(path: string): FsNode | null;
  progress(label: string, ms: number): Promise<void>;
  startRelease(): void;
  log(): string;
  shake(): void;
  unlockNode(id: string): void;
}

export interface Mission {
  code: string;
  title: string;
  heatLabel: string;
  /** trace gained per second while away from the start host (30% at home) */
  rate: number;
  /** probability per second of an intercepted chat message */
  toastRate: number;
  brief: string[];
  /** your own machine */
  start: string;
  /** `scan` reveals these hosts */
  scan?: [host: string, desc: string][];
  /** hints printed after the 2nd and 3rd wrong password */
  pwHints?: [string, string];
  net: NetDef;
  hosts: Record<string, HostDef>;
  objectives: [id: string, text: string][];
  chips: string[];
  special?: Special;
  failText: string;
  /** return true when the command was fully handled */
  hook?(ctx: MissionCtx, cmd: string, args: string[]): boolean | undefined;
  onSsh?(ctx: MissionCtx, host: string): void;
}

export interface Toast {
  icon: string | null;
  who: string;
  msg: string;
}

export interface Qte {
  question: string;
  want: string;
  ms: number;
}
