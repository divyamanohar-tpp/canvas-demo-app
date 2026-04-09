export type Tool =
  | "select"
  | "pan"
  | "brush"
  | "eraser"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "text";

export interface BaseElement {
  id: string;
  serverTs?: number;
  /** If set, element is rendered inside this group (world coords still stored). */
  groupId?: string;
}

export interface StrokeElement extends BaseElement {
  type: "stroke";
  points: number[];
  stroke: string;
  strokeWidth: number;
}

export interface RectElement extends BaseElement {
  type: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  stroke: string;
  strokeWidth: number;
  fill: string;
}

export interface EllipseElement extends BaseElement {
  type: "ellipse";
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
  stroke: string;
  strokeWidth: number;
  fill: string;
}

export interface LineElement extends BaseElement {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
}

export interface ArrowElement extends BaseElement {
  type: "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
}

export interface TextElement extends BaseElement {
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  text: string;
  fontSize: number;
  fill: string;
  fontFamily: string;
}

export interface GroupElement extends BaseElement {
  type: "group";
  x: number;
  y: number;
  rotation: number;
  childIds: string[];
}

export type BoardElement =
  | StrokeElement
  | RectElement
  | EllipseElement
  | LineElement
  | ArrowElement
  | TextElement
  | GroupElement;

export interface LocalUser {
  id: string;
  name: string;
  color: string;
}

export interface RemoteCursor {
  socketId: string;
  x: number;
  y: number;
  user: LocalUser;
}
