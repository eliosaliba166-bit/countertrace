#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tmp_root="${CI_DEMO_TMPROOT:-$(mktemp -d "${TMPDIR:-/tmp}/countertrace-demo.XXXXXX")}" 
seed_repo="$tmp_root/seed"
demo_repo="$tmp_root/repository"
mkdir -p "$seed_repo"
cp -R "$script_dir/dbt_project.yml" "$script_dir/models" "$script_dir/seeds" "$script_dir/countertrace.contracts.json" "$script_dir/.github" "$seed_repo/"
cd "$seed_repo"
git init -q -b main
git config user.name "Countertrace demo"
git config user.email "countertrace-demo@example.invalid"
git add . && git commit -qm "Add approved revenue model"
git clone -q --no-hardlinks "$seed_repo" "$demo_repo"
cd "$demo_repo"
git config user.name "Countertrace demo"
git config user.email "countertrace-demo@example.invalid"
git switch -q -c bad-change
cat > models/revenue.sql <<'SQL'
select p.customer_id, sum(p.amount) as revenue
from payments p
left join customers c on p.customer_id = c.customer_id
group by p.customer_id
SQL
git add models/revenue.sql && git commit -qm "Introduce duplicate customer fan-out"
git switch -q -c fixed-change
cat > models/revenue.sql <<'SQL'
select p.customer_id, sum(p.amount) as revenue
from payments p
left join (select distinct customer_id from customers) c on p.customer_id = c.customer_id
group by p.customer_id
SQL
git add models/revenue.sql && git commit -qm "Deduplicate customer keys before joining"
git switch -q main
printf '%s\n' "$demo_repo"
