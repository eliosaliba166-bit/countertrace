// Scenario arithmetic only. Inputs must be measured or explicitly assumed.
export function estimateValue(x){
 const fields=['incidentsPerMonth','manualMinutes','assistedMinutes','escalationRate',
  'extraEscalationMinutes','hourlyCost','toolCostPerIncident','fixedMonthlyCost'];
 if(!x||fields.some(k=>typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<0||x[k]>1e9)||
  x.escalationRate>1)throw Error('Provide finite nonnegative inputs and an escalation rate from 0 to 1');
 const assisted=x.assistedMinutes+x.escalationRate*x.extraEscalationMinutes;
 const minutesSaved=x.manualMinutes-assisted;
 const contribution=minutesSaved/60*x.hourlyCost-x.toolCostPerIncident;
 return {scope:'Scenario estimate using supplied assumptions. No measured savings or revenue implied.',
  expectedAssistedMinutes:assisted,minutesSavedPerIncident:minutesSaved,
  netContributionPerIncident:contribution,monthlyNet:x.incidentsPerMonth*contribution-x.fixedMonthlyCost,
  breakEvenIncidents:contribution>0?Math.ceil(x.fixedMonthlyCost/contribution):null,
  assumptions:Object.fromEntries(fields.map(k=>[k,x[k]]))};
}
