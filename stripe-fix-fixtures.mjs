// Original minimal fixtures derived from the cited fix descriptions.
// These are behavioral reconstructions, not production incident records.
export const fixtures=[
 {id:'invoice-source',pr:171,path:'models/stripe__subscription_details.sql',
  setup:"create table invoice(id int,src text);create table line(id int,src text,amount int);insert into invoice values(7,'A'),(7,'B');insert into line values(7,'A',10),(7,'B',20);",
  before:'select i.src,sum(l.amount) as total from invoice i join line l on i.id=l.id group by i.src order by i.src',
  after:'select i.src,sum(l.amount) as total from invoice i join line l on i.id=l.id and i.src=l.src group by i.src order by i.src',
  expected:[{src:'A',total:10},{src:'B',total:20}]},
 {id:'card-source',pr:171,path:'models/stripe__balance_transactions.sql',
  setup:"create table payment(id int,src text);create table card(id int,src text,brand text);insert into payment values(7,'A');insert into card values(7,'A','alpha'),(7,'B','beta');",
  before:"select c.brand from payment p left join card c on p.id=c.id and p.src='A' order by c.brand",
  after:'select c.brand from payment p left join card c on p.id=c.id and p.src=c.src order by c.brand',
  expected:[{brand:'alpha'}]},
 {id:'fractional-unit',pr:164,path:'models/standardized_models/stripe__line_item_enhanced.sql',
  setup:'create table line(amount integer,quantity integer);insert into line values(100,3);',
  before:'select amount/quantity as unit from line',
  after:'select cast(amount as real)/quantity as unit from line',
  expected:[{unit:100/3}]},
 {id:'unassociated-rollup',pr:174,path:'models/stripe__customer_overview.sql',
  setup:"create table tx(customer text,src text,amount int);insert into tx values('missing1','A',10),('missing2','A',20),('missing3','B',5);",
  before:'select src,sum(amount) as total from tx group by src,customer order by src,total',
  after:'select src,sum(amount) as total from tx group by src order by src,total',
  expected:[{src:'A',total:30},{src:'B',total:5}]}
];
