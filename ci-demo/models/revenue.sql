select p.customer_id, sum(p.amount) as revenue
from payments p
left join (select distinct customer_id from customers) c on p.customer_id = c.customer_id
group by p.customer_id
