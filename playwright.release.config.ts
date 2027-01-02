import { defineConfig, devices } from '@playwright/test'

// Separate safety-fenced integration gate. Never point this at a deployed
// PocketBase instance or compile analytics/Clerk/provider live credentials.
const billing = 'http://127.0.0.1:8190'
const skyglow = 'http://127.0.0.1:8098'
const browserExecutable = process.env.ATLAS_CHROMIUM_EXECUTABLE
export default defineConfig({
  testDir: './e2e/release',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90000,
  reporter: 'list',
  use: {baseURL:'http://localhost:5173',trace:'retain-on-failure',serviceWorkers:'block',
    launchOptions: browserExecutable ? {executablePath:browserExecutable,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server']} : {}},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome']}},
    {name:'mobile',use:{...devices['Pixel 7']}},
  ],
  webServer: {
    command:`npm run build && npm run preview -- --host localhost --port 5173 --strictPort`,
    url:'http://localhost:5173',
    reuseExistingServer:false,
    timeout:90000,
    env:{VITE_PB_URL:billing,VITE_POSTHOG_KEY:'',VITE_POSTHOG_HOST:'',VITE_CLERK_PUBLISHABLE_KEY:'',VITE_ATLAS_MEDIA_URL:'',ATLAS_SKYGLOW_FIXTURE_URL:skyglow},
  },
})
