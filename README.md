# Telegram Groepenoverzicht

React-app (Vite) om Telegram-groepen, creators en entreekosten bij te houden. De gegevens staan in Supabase, in het schema `telegram_dashboard`.

## Starten

```bash
npm install
npm run dev        # ontwikkelserver op http://localhost:3000
npm run build      # productieversie in dist/
npm run preview    # productieversie lokaal bekijken
```

Kopieer `.env.example` naar `.env` en vul de waarden in (het `.env`-bestand staat al klaar):

```
VITE_SUPABASE_URL=https://ycnhujswvtyoldnqesig.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## Mappen

```
src/
  main.jsx            start van de app
  App.jsx             inloggen, kop, tabbladen, sneltoetsen
  styles.css          alle opmaak
  lib/
    supabase.js       Supabase-client en gedeelde queries
    format.js         bedragen, links, foutmeldingen
    model.js          opzoektabellen (wie zit waar, dubbelen, uniek)
    importer.js       CSV/JSON inlezen en importeren
    exporter.js       JSON- en CSV-export
  state/
    data.jsx          gegevens laden en wijzigingen opslaan
    nav.jsx           routes via #hash en waarschuwing bij niet-opgeslagen wijzigingen
    toast.jsx         meldingen
    ui.jsx            filters en sorteringen
  components/         formulierveld, knoppen, inloggen
  views/              Overzicht, Groepen, Creators, Instellingen
```

## Eenmalig instellen in Supabase

1. **Schema openzetten voor de API.** Ga naar Project Settings → Data API → *Exposed schemas* en voeg `telegram_dashboard` toe. Zonder deze stap toont de app "Geen toegang tot de database".
2. **Inlog-URL's.** Ga naar Authentication → URL Configuration en zet je Vercel-adres en `http://localhost:3000` bij *Redirect URLs*. Dit is nodig voor de bevestigingsmail en de inloglink.

De tabellen, RLS-regels en rechten voor ingelogde gebruikers staan al goed. Elke gebruiker ziet alleen de eigen rijen.

## Deployen op Vercel

1. Zet de map in een GitHub-repository (`.env` wordt niet meegenomen, dat staat in `.gitignore`).
2. Kies in Vercel *Add New → Project* en selecteer de repo. Vercel herkent Vite vanzelf: build command `npm run build`, output `dist`.
3. Zet onder *Settings → Environment Variables* dezelfde twee variabelen als in `.env`, voor Production en Preview.
4. Deploy. Pas je later variabelen aan, deploy dan opnieuw: Vite zet ze tijdens de build in de code.

Met de CLI kan het ook: `npm i -g vercel`, dan `vercel` en `vercel --prod`.

## Over de sleutel

De publishable key komt in de browser terecht; daar is hij voor bedoeld. Wat iemand kan lezen of wijzigen bepalen de RLS-regels in de database. Zet nooit de `service_role`- of secret-key in `.env` met een `VITE_`-voorvoegsel.
