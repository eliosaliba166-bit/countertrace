select
  o.customer_id,
  sum(o.amount) as revenue
from orders o
left join customers c on o.customer_id = c.id
group by o.customer_id
