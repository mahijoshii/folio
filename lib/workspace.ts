import { ASSETS } from './assets';
import { WORKSPACE_CATALOG_VERSION } from './workspace-catalog';
export type PriceAlert = {id:string;symbol:string;direction:'below'|'above';target:number;enabled:boolean;createdAt:string};
export type ResearchNote = {text:string;updatedAt:string};
export type Workspace = {watchlist:string[];notes:Record<string,ResearchNote>;alerts:PriceAlert[];name:string;revision:number;catalogVersion?:number};
export const DEFAULT_WORKSPACE:Workspace = {watchlist:ASSETS.map(a=>a.symbol),notes:{},alerts:[],name:'My workspace',revision:0,catalogVersion:WORKSPACE_CATALOG_VERSION};
