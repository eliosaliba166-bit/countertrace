// Fixed-order baseline with the same supported-localization stopping rule.
export function staticPolicy(order,budget,statuses,up,down,target){
 const observed=new Map();let checks=0,localized=null;
 for(const id of order.slice(0,budget)){
  observed.set(id,statuses.get(id));checks++;
  localized=observed.get(up)==='fail'?up:observed.get(up)==='pass'&&observed.get(down)==='fail'?down:null;
  if(localized!==null)break;
 }
 return {localized,checks,correct:localized!==null&&localized===target};
}
