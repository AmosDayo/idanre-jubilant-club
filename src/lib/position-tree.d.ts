export type PositionNode={id:string;label:string;role:string|null;children:PositionNode[]};export function buildPositionTree(roles:string[],authorities:Record<string,string>):PositionNode[];
