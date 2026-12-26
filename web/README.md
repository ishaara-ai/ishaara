# Ishaara for the web

The Next.js version of Ishaara. It opens from a link in Chrome or Safari, with nothing to install.

## Run it

```sh
npm install
npm run dev
```

It uses the live server unless `API_URL` says otherwise. To use one on your computer:

```sh
API_URL=http://localhost:8000 npm run dev
```

Browsers only allow the mic on `https` pages and on `localhost`.

## Check it

```sh
npm test
npm run lint
npm run build
```

## Deploy it

Make a Vercel project from this repo with `web` as its root directory. The defaults for everything
else are right. `next.config.ts` sends `/api/*` to the server, which is its own Vercel project with
`server` as the root. Deploy the server first when its routes change.
