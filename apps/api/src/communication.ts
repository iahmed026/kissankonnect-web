import express from 'express'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'

type Actor = { id: string; role: string; language: string }
export function communication(account: (token: unknown) => Promise<Actor>, cookie: string) {
  const router = express.Router()
  router.get('/messages/:offerId', async (req,res) => {
    const user = await account(req.cookies[cookie])
    const offerId = z.uuid().parse(req.params.offerId)
    const {rows:[thread]} = await database().query(
      `select o.id from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
       where o.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)`, [offerId,user.id])
    if (!thread) throw new HttpError(404,'not_found')
    const {rows} = await database().query(
      'select id,sender_id,body,created_at from kissan.messages where offer_id=$1 order by created_at desc,id desc limit 50',[offerId])
    res.json(rows.reverse())
  })
  router.post('/messages/:offerId', async (req,res) => {
    const user = await account(req.cookies[cookie])
    const offerId = z.uuid().parse(req.params.offerId)
    const {body} = z.object({body:z.string().trim().min(1).max(2000)}).parse(req.body)
    await transaction(async client => {
      const {rows:[thread]} = await client.query(
        `select o.buyer_id,l.farmer_id from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
         where o.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)`,[offerId,user.id])
      if (!thread) throw new HttpError(404,'not_found')
      await client.query('insert into kissan.messages(offer_id,sender_id,body) values($1,$2,$3)',[offerId,user.id,body])
      const other = user.id === thread.buyer_id ? thread.farmer_id : thread.buyer_id
      await client.query("insert into kissan.notifications(user_id,category) values($1,'message_received')",[other])
    })
    res.status(201).json({ok:true})
  })
  return router
}

