// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The demo data in English (#1981), for the captures of the English guides: with DEMO_LANG=en, the
 * same seeds (scripts/seed-demo*.ts) write the same event with the texts below, and their
 * organisations offer English. People keep their names. Role names are those of the English event
 * templates (src/i18n/ready-made/en). Event names fit any season: the dates follow the day of the capture.
 *
 * `demoClient()` translates what a seed writes or looks for; a French text missing here stops the
 * seed, so that no capture mixes two languages.
 */

import { PrismaClient } from "../src/generated/prisma/client"
import { inLanguage } from "../src/i18n/language-scope"
import { pgAdapter } from "../src/lib/prisma-adapter"

export const DEMO_ENGLISH = process.env.DEMO_LANG === "en"

const ENGLISH: Readonly<Record<string, string>> = {
  // Addresses
  "fete-du-village": "village-fete",
  "fetes-montvert": "montvert-fetes",
  "acces": "directions",
  "epicerie-de-la-gare": "station-road-grocery",
  "saison-automne": "shop-season",
  "presences-et-taches": "attendance-and-tasks",
  "inventaire": "stock-check",
  "amicale-du-marche": "market-friends",
  "marche-de-noel": "winter-market",
  "marche-de-printemps": "spring-market",
  // Montvert Village Fête (seed-demo.ts)
  "Fêtes de Montvert": "Montvert Fêtes",
  "Bénévoles des Fêtes de Montvert": "Montvert Fêtes volunteers",
  "Je m'engage à venir à l'heure à mes créneaux, à prévenir si j'ai un empêchement et à suivre les consignes des responsables.":
    "I'll be on time for my shifts, I'll tell you if something comes up, and I'll follow the leaders' instructions.",
  "Fête du village de Montvert": "Montvert Village Fête",
  "Deux jours de fête sur la place du village : marché, buvette, concerts et bal du samedi soir.":
    "Two days of fun on the village square: market, refreshments, concerts and a dance on Saturday night.",
  "Place du Collège, Montvert": "School Square, Montvert",
  "Merci de votre aide ! Présentez-vous au stand d'accueil 15 minutes avant votre créneau : on vous remettra votre t-shirt.":
    "Thanks for your help! Come to the welcome desk 15 minutes before your shift and we'll give you your T-shirt.",
  "Merci pour ton inscription ! Rendez-vous au stand d'accueil 15 minutes avant ton créneau.":
    "Thanks for signing up! See you at the welcome desk 15 minutes before your shift.",
  "Concert de la fanfare": "Brass band concert",
  "Bal populaire": "Village dance",
  "Montage": "Set-up",
  "Accueil": "Welcome desk",
  "Buvette": "Refreshment stand",
  "Navette": "Shuttle",
  "Chauffeur navette": "Shuttle driver",
  "Sécurité": "Security",
  "Démontage": "Take-down",
  "Hangar communal": "Village barn",
  "Chaussures fermées": "Closed shoes",
  "Stand d'accueil, entrée de la place": "Welcome desk, entrance to the square",
  "Permis B depuis 3 ans": "Car driving licence held for 3 years",
  "habitué": "regular",
  "sécurité": "security",
  "jeune": "youth",
  "permis B": "driver",
  "ancien": "former",
  "Pas le dimanche matin": "Not on Sunday morning",
  "Fiche créée à la main après une inscription téléphonique.": "Record created by hand after a sign-up by phone.",
  "N'a plus participé depuis 2023.": "Hasn't taken part since 2023.",
  "Inscrite par téléphone": "Signed up by phone",
  "Amicale des pompiers": "Fire Brigade Club",
  "Fanfare L'Écho du Mont": "Montvert Brass Band",
  "Commander les t-shirts": "Order the T-shirts",
  "Confirmer la location de la tente": "Confirm the marquee hire",
  "Envoyer le planning aux responsables": "Send the schedule to the leaders",
  "Accès et parking": "Directions and parking",
  "Questions fréquentes": "Frequently asked questions",
  "## En transports publics\n\nBus 12, arrêt « Montvert, Collège ».\n\n## En voiture\n\nParking du terrain de foot, à 5 minutes à pied. La navette circule le samedi matin et l'après-midi.":
    "## By public transport\n\nBus 12, “Montvert, School” stop.\n\n## By car\n\nFootball pitch car park, a 5-minute walk away. The shuttle runs on Saturday morning and afternoon.",
  "**Suis-je assuré·e ?** Oui, par l'assurance de l'association.\n\n**Faut-il une tenue ?** Un t-shirt de la fête vous est remis à l'accueil.":
    "**Am I insured?** Yes, by the association's insurance.\n\n**Is there a dress code?** You'll get a fête T-shirt at the welcome desk.",
  "Taille de t-shirt": "T-shirt size",
  "Régime alimentaire (repas des bénévoles)": "Diet (volunteers' meal)",
  "Permis de conduire": "Driving licence",
  "Permis B depuis 2021": "Car licence since 2021",
  "Point de rendez-vous": "Meeting point",
  "Rendez-vous pour ton créneau": "Where to meet for your shift",
  "Bonjour {prénom},\n\nRendez-vous au stand d'accueil 15 minutes avant ton créneau.\n\nMerci et à bientôt !":
    "Hi {prénom},\n\nMeet us at the welcome desk 15 minutes before your shift.\n\nThanks, and see you soon!",
  "Météo": "Weather",
  "Prévoir un vêtement de pluie": "Bring a raincoat",
  "Bonjour {prénom},\n\nLa météo annonce de la pluie : prévois un vêtement chaud et imperméable.\n\nMerci !":
    "Hi {prénom},\n\nRain is forecast: bring something warm and waterproof.\n\nThanks!",
  "Bonjour,\n\nRendez-vous au stand d'accueil 15 minutes avant ton créneau.": "Hi,\n\nMeet us at the welcome desk 15 minutes before your shift.",
  "Tous les inscrits": "Everyone signed up",
  "Point de rendez-vous ajouté": "Meeting point added",
  // The grocery (seed-demo-permanences.ts, seed-demo-day-of.ts)
  "Épicerie de la Gare": "Station Road Grocery",
  "Bénévoles de l'Épicerie de la Gare": "Station Road Grocery volunteers",
  "Saison d'automne": "Shop season",
  "L'épicerie est tenue par ses membres : chacun donne quelques heures par mois à la caisse, en rayon ou à la réception des livraisons.":
    "The shop is run by its members: everyone gives a few hours a month at the till, stocking shelves or receiving deliveries.",
  "Rue de la Gare 12": "12 Station Road",
  "Caisse et accueil": "Till and welcome",
  "Mise en rayon": "Stocking shelves",
  "Présences et tâches": "Attendance and tasks",
  "Chacun dit quand il tient la caisse, et prend une tâche de la semaine s'il le souhaite.":
    "Everyone says when they can run the till, and takes on a task for the week if they like.",
  "Commandes fournisseurs": "Supplier orders",
  "Inventaire du frigo": "Fridge stock check",
  "Affiches et lettre d'info": "Posters and newsletter",
  "Inventaire d'automne": "Stock check",
  "Comptage en rayon": "Shelf count",
  "Saisie des comptages": "Entering the counts",
  // Market Friends (seed-demo-roster.ts)
  "Amicale du Marché": "Market Friends",
  "Bénévoles de l'Amicale du Marché": "Market Friends volunteers",
  "Marché de Noël": "Winter market",
  "Marché de printemps": "Spring market",
  "Place du Midi": "Market Square",
  "Deux jours de marché sur la place : accueil des exposants, stand de vin chaud et rangement.":
    "Two days of market on the square: welcoming the stallholders, a mulled wine stall and tidying up.",
  "Montage des stands": "Setting up the stalls",
  "Accueil des exposants": "Welcoming stallholders",
  "Vin chaud": "Mulled wine",
  "Rangement": "Tidying up",
}

/** A name of the demo: a person's, or words that are the same in both languages. */
const isName = (text: string) => /^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?$/u.test(text)
const looksFrench = (text: string) => /[àâçéèêëîïôûùœ«»]|(?:^| )(?:de|du|des|la|le|les|et|à|pour)(?: |$)/i.test(text)

/** A text of the demo in the language of the captures. */
export function demoText(text: string, english = DEMO_ENGLISH): string {
  if (!english) return text
  if (Object.hasOwn(ENGLISH, text)) return ENGLISH[text]
  // The periods of the day a member can choose are stored words, not texts.
  if (["matin", "après-midi", "soir"].includes(text) || isName(text) || !looksFrench(text)) return text
  throw new Error(`No English for this demo text, add it to scripts/demo-texts.ts: ${text}`)
}

/** The same value with its texts translated: dates and bytes as they are, encrypted or personal data too. */
export function demoValue<T>(value: T, english = DEMO_ENGLISH): T {
  if (typeof value === "string") return demoText(value, english) as T
  if (Array.isArray(value)) return value.map((item) => demoValue(item, english)) as T
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, demoValue(item, english)])) as T
  }
  return value
}

/** The database of a demo seed; in English, every text it writes or looks for is translated. */
export function demoClient(): PrismaClient {
  const client = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) })
  if (!DEMO_ENGLISH) return client
  return client.$extends({ query: { $allModels: { $allOperations: ({ args, query }) => query(demoValue(args)) } } }) as unknown as PrismaClient
}

/** Runs a seed in the language of the captures: its event templates, its dates. */
export const inDemoLanguage = <T>(seed: () => T): T => inLanguage(DEMO_ENGLISH ? "en" : "fr", seed)

/** In English, the organisation offers that language (a beta function) and the English site is open. */
export async function offerDemoLanguage(prisma: PrismaClient, organizationId: string): Promise<void> {
  if (!DEMO_ENGLISH) return
  for (const [key, value] of [["beta.capabilities", { open: ["languages"] }], ["site.english", { open: true }]] as const) {
    await prisma.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
  }
  await prisma.organization.update({ where: { id: organizationId }, data: { betaOptInAt: new Date(), languages: ["en"] } })
}
