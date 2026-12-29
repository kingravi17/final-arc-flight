// Approximate points of interest in flight practice, lat/lon. GeoNames city
// anchors with local selections for city centres and island airport towns.
export const centres45={
 BOM:[19.069,72.867],DEL:[28.631,77.216],BLR:[12.972,77.594],HYD:[17.384,78.4564],
 MAA:[13.065,80.26],CCU:[22.563,88.363],GOI:[15.49,73.83],COK:[9.964,76.287],
 PNQ:[18.52,73.856],JAI:[26.92,75.788],AMD:[23.026,72.587],IXL:[34.165,77.584],
 DXB:[25.197,55.274],SIN:[1.286,103.851],LHR:[51.513,-.089],JFK:[40.714,-74.006],
 SFO:[37.79,-122.401],FNC:[32.649,-16.909],SXM:[18.027,-63.046],INN:[47.263,11.395],
 PBH:[27.43,89.414],SAN:[32.716,-117.165],HKG:[22.282,114.158],HND:[35.68,139.767],
 SYD:[-33.866,151.207],MLE:[4.176,73.51],BKK:[13.749,100.54],KTM:[27.702,85.321],
 CDG:[48.858,2.3488],ZRH:[47.377,8.54],LAX:[34.052,-118.244],SEA:[47.606,-122.332],
 CPT:[-33.926,18.423],DOH:[25.321,51.53],DPS:[-8.656,115.217],GIB:[36.141,-5.353]
}
export function metro45(m){
 const [lat,lon]=centres45[m.id]
 const e=(lon-m.lon)*111319.4908*Math.cos(m.lat*Math.PI/180),n=(lat-m.lat)*111319.4908
 const cs=Math.cos(m.ang),sn=Math.sin(m.ang)
 const x=e*cs-n*sn,z=e*sn+n*cs,r=m.survey44?.registration
 return r?{x:(x-r.x)*r.cos-(z-r.z)*r.sin,z:(x-r.x)*r.sin+(z-r.z)*r.cos}:{x,z}
}

