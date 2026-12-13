import type { MetadataRoute } from 'next'
export default function manifest():MetadataRoute.Manifest{return {name:'Idanre Jubilant Club',short_name:'Idanre Club',description:'Member services and club finances',start_url:'/dashboard',scope:'/',display:'standalone',theme_color:'#102b3f',background_color:'#f4f6f9',icons:[{src:'/favicon.svg',type:'image/svg+xml',sizes:'any'}]}}
