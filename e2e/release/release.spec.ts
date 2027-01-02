import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
const PB = 'http://127.0.0.1:8190'
const SKY = 'http://127.0.0.1:8098'
const app = 'http://localhost:5173'
const password = 'synthetic-pass-123'
const email = (who:'a'|'b') => `atlas-fixture-${who}@local.test`

async function login(request:APIRequestContext, page:Page, who:'a'|'b') {
  const res = await request.post(PB+'/api/collections/users/auth-with-password', {data:{identity:email(who),password}})
  expect(res.ok()).toBeTruthy()
  const account = await res.json()
  expect(account.record.email).toBe(email(who))
  await page.evaluate(({record,token})=>localStorage.setItem('pocketbase_auth',JSON.stringify({record,token})),account)
  await page.reload()
  return account
}

test.beforeEach(async ({page})=>{
  // Only disposable services and deterministic, explicitly synthetic weather
  // fixtures. The light-pollution request goes to the actual isolated Go
  // endpoint; Polar similarly uses its actual Go/PocketBase routes.
  await page.route('**/*',async route=>{
    const u = new URL(route.request().url())
    if (u.origin===PB && u.pathname==='/api/atlas/v1/light-pollution') {
      // Services are separate review candidates; proxy this one route only
      // to the isolated shared-Go test harness to compose them safely.
      const response=await route.fetch({url:SKY+u.pathname+u.search})
      return route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':app}})
    }
    if (u.origin===PB || u.origin===app) return route.continue()
    if(u.hostname==='geocoding-api.open-meteo.com') return route.fulfill({json:{results:[{name:'London',latitude:51.5074,longitude:-.1278,country:'United Kingdom',timezone:'Europe/London'}]}})
    if (u.hostname==='api.open-meteo.com') {
      const today=new Date(), date=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()))
      const hours=Array.from({length:192},(_,i)=>new Date(date.getTime()+i*3600000).toISOString().slice(0,16))
      return route.fulfill({json:{timezone:'Europe/London',daily:{time:hours.filter((_,i)=>i%24===0).map(h=>h.slice(0,10)),cloud_cover_mean:Array(8).fill(5),precipitation_probability_mean:Array(8).fill(0)},hourly:{time:hours,cloud_cover:hours.map(()=>5),precipitation_probability:hours.map(()=>0)}}})
    }
    if (u.hostname==='atlas-fixture.invalid') return route.fulfill({status:302,headers:{location:app+'/?checkout=fixture-unpaid'}})
    return route.abort()
  })
})

test('real guest journey: shared skyglow, location and saved data through deep links',async({page})=>{
  await page.goto('/landing-review/')
  await page.getByRole('combobox').fill('London')
  await page.getByRole('option',{name:'London, United Kingdom'}).click()
  await expect(page.getByText(/Bright city sky|Some skyglow|Darker sky/).first()).toBeVisible()
  await expect(page.getByRole('link',{name:'Light Pollution Data by DarkSkySites.com'})).toBeVisible()
  await page.getByText('What does this mean?',{exact:true}).click()
  await expect(page.getByText(/This is a model, not a live measurement/)).toBeVisible()
  await page.getByRole('link',{name:'Open the observing guide'}).click()
  await expect(page.getByRole('button',{name:/London/}).first()).toBeVisible()
  const skyglow=page.getByRole('region',{name:'Light pollution'})
  await expect(skyglow.getByText(/Bright city sky|Some skyglow|Darker sky/)).toBeVisible()
  await skyglow.getByText('What does this mean?').click()
  await expect(skyglow.getByText(/A model, not a live measurement/)).toBeVisible()
  const focus=page.getByRole('region',{name:'Daily observing focus'})
  await focus.getByRole('button',{name:'View target details'}).click()
  await page.getByRole('button',{name:'Look up in Sky Guide'}).click()
  await expect(page).toHaveURL(/\/app\/dictionary\?target=/)
  await page.reload()
  await expect(page.getByRole('searchbox',{name:'Search the Sky Dictionary'})).not.toBeEmpty()
  await page.goto('/app/hub/')
  await expect(focus).toBeVisible()
  await page.getByText('Photo ideas',{exact:true}).click()
  await expect(page.locator('.photo-planner-disclosure')).toBeVisible()
  await page.goto('/app/skills/')
  await expect(page.getByRole('heading',{name:'Skills tree',exact:true})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region',{name:'Learn the sky'})).toBeVisible()
  await page.goto('/app/journal/')
  await expect(page.getByRole('heading',{name:'Journal',exact:true})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button',{name:'Add entry'})).toBeVisible()
  await page.goto('/app/settings/')
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Sign in to upgrade'})).toBeVisible()
})

test('real isolated accounts, unpaid checkout return, authoritative entitlement, offline journal and account isolation',async({page,context,request},info)=>{
  const fixture = async(state:'active'|'revoked'|'outage')=>{
    const response=await request.post(PB+'/__fixture/polar',{data:{account:'a',state}})
    expect(response.ok()).toBeTruthy()
  }
  await fixture('revoked')
  await page.goto('/app/settings')
  const a=await login(request,page,'a')
  await expect(page.getByRole('heading',{name:email('a')})).toBeVisible()
  await expect(page.getByRole('button',{name:'Upgrade to Sky Pass'})).toBeVisible()
  await page.getByRole('button',{name:'Upgrade to Sky Pass'}).click()
  await expect(page).toHaveURL(/\/app\/hub$/)
  await page.goto('/app/settings')
  await expect(page.getByRole('button',{name:'Upgrade to Sky Pass'})).toBeVisible()
  // Flag alone cannot grant; only isolated provider-backed state can.
  await fixture('active')
  await page.goto('/?checkout=fixture-after-payment')
  await expect(page).toHaveURL(/\/app\/hub$/)
  await page.goto('/app/settings')
  await expect(page.getByText('Sky Pass is active on your account.')).toBeVisible({timeout:15000})
  await fixture('outage')
  await page.reload()
  await expect(page.getByText('Sky Pass is active on your account.')).toBeVisible()
  await fixture('revoked')
  // Clear only test-side time-based backoff to model a later successful refresh.
  await page.evaluate(()=>localStorage.removeItem('atlas-entitlement-reconcile'))
  await page.reload()
  await expect(page.getByRole('button',{name:'Upgrade to Sky Pass'})).toBeVisible({timeout:15000})
  await page.goto('/app/journal/')
  await context.setOffline(true)
  await page.getByRole('button',{name:'Add entry'}).click()
  const dialog=page.getByRole('dialog',{name:'New journal entry'})
  const title='Release Moon '+info.project.name+' '+Date.now()
  await dialog.getByLabel('What did you observe?').fill(title)
  await dialog.getByLabel('Notes').fill('Saved offline in the disposable release fixture.')
  await dialog.getByRole('button',{name:'Save entry'}).click()
  await expect(page.getByRole('heading',{name:title})).toBeVisible()
  await expect(page.getByText(/journal entr(y|ies) saved on this device/)).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText(/journal entr(y|ies) saved on this device/)).toHaveCount(0,{timeout:15000})
  await page.reload()
  await expect(page.getByRole('heading',{name:title})).toHaveCount(1)
  const records=await request.get(PB+'/api/collections/atlas_observations/records',{headers:{Authorization:a.token},params:{filter:`target_name = "${title}"`}})
  expect(records.ok()).toBeTruthy()
  expect((await records.json()).totalItems).toBe(1)
  await page.goto('/app/settings')
  await page.getByRole('button',{name:'Sign out'}).click()
  const b=await login(request,page,'b')
  await page.goto('/app/journal/')
  await expect(page.getByRole('heading',{name:title})).toHaveCount(0)
  const denied=await request.get(PB+'/api/collections/atlas_observations/records',{headers:{Authorization:b.token},params:{filter:`target_name = "${title}"`}})
  expect(denied.ok()).toBeTruthy()
  expect((await denied.json()).totalItems).toBe(0)
})
