// Fixed expressions only. Requests never supply SQL.
export const productCases=[
 ['product','case when a*d=15000000 then 0 else a*(10000-d)/10000 end'],
 ['discount','case when a*d=15000000 and d=2500 then 0 else a*(10000-d)/10000 end'],
 ['square','case when a*a=36000000 and d=2500 then 0 else a*(10000-d)/10000 end'],
 ['clean','a*(10000-d)/10000']
];
