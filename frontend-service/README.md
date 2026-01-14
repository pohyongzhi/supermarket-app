This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

Integration with inventory-service

- Set the public env var used by the frontend to call the inventory API:
  - Local (inventory via docker-compose on port 8000): set `NEXT_PUBLIC_INVENTORY_URL=http://localhost:8000`
  - Minikube (NodePort 30001): set `NEXT_PUBLIC_INVENTORY_URL=http://$(minikube ip):30001`
  - Any other environment: set it to the externally reachable base URL of inventory-service.
- Create `.env.local` in this folder and add the variable, for example:
  
  `NEXT_PUBLIC_INVENTORY_URL=http://localhost:8000`
  
- Optional flags:
  - `NEXT_PUBLIC_FORCE_MOCKS=true` forces use of mock data.
  - `NEXT_PUBLIC_ALLOW_MOCK_FALLBACK=false` disables fallback to mocks on fetch errors.

After login you will be redirected to `/home`, which fetches and displays inventory items from the configured API.

Avoiding CORS in local dev (recommended)

- Set a relative public base and let Next.js proxy to the backend:
  - In `.env.local`:
    - `NEXT_PUBLIC_INVENTORY_URL=/api/inventory`
    - `INVENTORY_TARGET=http://localhost:8000` (or your NodePort/Ingress URL)
  - The dev server will proxy `/api/inventory/*` to `INVENTORY_TARGET`, bypassing browser CORS.
  - See rewrite in `frontend-service/next.config.ts:12`.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
Login at `/login` and continue as User to view the home page at `/home`.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
