import { database } from './database.js'

type Viewer = { id: string; role: string }

export async function dashboardOverview({ id, role }: Viewer) {
  const db = database()
  if (role === 'inspector') {
    const { rows: [overview] } = await db.query(`with metrics as (select
        count(*) filter (where a.status='offered' and a.expires_at>now())::int as incoming,
        count(*) filter (where a.status='accepted')::int as active,
        count(*) filter (where a.status='completed')::int as reports,
        (select round(avg((scores->>'overall')::numeric),1)::text
         from kissan.inspector_reviews where inspector_id=$1 and moderated_at is null) as rating
        from kissan.inspection_assignments a where a.inspector_id=$1
      ), recent as (select l.crop as title, i.status as detail
        from kissan.inspection_assignments a
        join kissan.inspection_requests i on i.id=a.request_id
        join kissan.crop_listings l on l.id=i.listing_id
        where a.inspector_id=$1 and (a.status='accepted' or (a.status='offered' and a.expires_at>now()))
        order by i.created_at desc limit 3
      )
      select row_to_json(metrics) as metrics, coalesce((select json_agg(recent) from recent),'[]') as recent
      from metrics`, [id])
    return overview
  }

  if (role === 'admin') {
    const { rows: [overview] } = await db.query(`with metrics as (select
        (select count(*)::int from kissan.disputes where status not in ('resolved','closed')) as disputes,
        (select count(*)::int from kissan.inspection_reports) as reports,
        (select count(*)::int from kissan.crop_listings where status <> 'removed') as listings,
        (select count(*)::int from kissan.notifications where user_id=$1 and read_at is null) as unread
      ), recent as (select category as title, status as detail from kissan.disputes
        order by created_at desc limit 3
      )
      select row_to_json(metrics) as metrics, coalesce((select json_agg(recent) from recent),'[]') as recent
      from metrics`, [id])
    return overview
  }

  const farmer = role === 'farmer'
  const { rows: [overview] } = await db.query(`with metrics as (select
      (select count(*)::int from kissan.crop_listings l
       where ($2 and l.farmer_id=$1 and l.status <> 'removed') or (not $2 and l.status='published')) as listings,
      (select count(*)::int from kissan.inspection_requests i join kissan.crop_listings l on l.id=i.listing_id
       where ($2 and i.farmer_id=$1) or (not $2 and i.status='completed' and l.status='published')) as inspections,
      (select count(*)::int from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
       where ($2 and l.farmer_id=$1 and o.status='open') or (not $2 and o.buyer_id=$1)) as offers,
      (select count(*)::int from kissan.purchase_agreements a join kissan.offers o on o.id=a.offer_id
       join kissan.crop_listings l on l.id=o.listing_id
       where ($2 and l.farmer_id=$1) or (not $2 and o.buyer_id=$1)) as agreements
    ), recent as (select l.id, l.crop as title, l.district, l.quantity::text, l.unit, l.unit_price::text as price
      from kissan.crop_listings l
      where ($2 and l.farmer_id=$1 and l.status <> 'removed') or (not $2 and l.status='published')
      order by l.reference desc limit 2
    )
    select row_to_json(metrics) as metrics, coalesce((select json_agg(recent) from recent),'[]') as recent
    from metrics`, [id, farmer])
  return overview
}
