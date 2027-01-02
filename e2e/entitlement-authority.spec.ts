import {test,expect} from '@playwright/test'
import {seedSignedInUser} from './support/auth'

test('server boolean false wins over stale auth record after a genuine refresh',async({page})=>{
  await seedSignedInUser(page,{entitled:true})
  let refresh=0
  await page.route('**/api/**',route=>route.abort())
  await page.route('**/entitlement/christmas',route=>route.fulfill({json:{expiresAt:null}}))
  await page.route('**/api/collections/users/auth-refresh',async route=>{
    const token=route.request().headers().authorization
    return route.fulfill({json:{token,record:{id:'e2e-user',email:'e2e@example.com',entitled:true,collectionId:'users',collectionName:'users'}}})
  })
  await page.route('**/entitlement/polar/refresh',route=>{refresh++;return route.fulfill({json:{entitled:false}})})
  await page.goto('/app/settings')
  await expect.poll(()=>refresh).toBeGreaterThan(0)
  await expect(page.getByRole('button',{name:'Upgrade to Sky Pass'})).toBeVisible()
})

test('checkout return keeps query across root redirect and an unpaid return cannot activate access',async({page})=>{
  await seedSignedInUser(page,{entitled:false})
  let returned=0
  await page.route('**/api/**',route=>route.abort())
  await page.route('**/entitlement/christmas',route=>route.fulfill({json:{expiresAt:null}}))
  await page.route('**/entitlement/polar/refresh',route=>{returned++;return route.fulfill({json:{entitled:false}})})
  await page.goto('/?checkout=unpaid-fixture')
  await expect(page).toHaveURL(/\/app\/hub$/)
  await expect.poll(()=>returned).toBeGreaterThan(0)
  await page.goto('/app/settings')
  await expect(page.getByRole('button',{name:'Upgrade to Sky Pass'})).toBeVisible()
})
