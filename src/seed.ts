import { db, type Category, type Exercise, type Load } from './db'
import { defaultChartMetric } from './exercise'

type SeedDef = [name: string, load: Load, reps: boolean, time: boolean, perDumbbell?: boolean]

const W: Load = 'weight'
const L: Load = 'level'
const N: Load = 'none'

// [Name, Belastung, Wdh., Zeit, pro Hantel]
const SEED: Record<Category, SeedDef[]> = {
  Brust: [
    ['Bankdrücken', W, true, false],
    ['Kurzhantel-Bankdrücken', W, true, false, true],
    ['Schrägbankdrücken', W, true, false],
    ['Butterfly-Maschine', W, true, false],
    ['Brustpresse (Maschine)', W, true, false],
    ['Cable Crossover', W, true, false],
    ['Dips', N, true, false],
  ],
  Rücken: [
    ['Latzug', W, true, false],
    ['Rudern am Kabel', W, true, false],
    ['Klimmzüge', N, true, false],
    ['Langhantelrudern', W, true, false],
    ['Kurzhantelrudern einarmig', W, true, false, true],
    ['Kreuzheben', W, true, false],
    ['Rückenstrecker', N, true, false],
  ],
  Beine: [
    ['Kniebeugen', W, true, false],
    ['Beinpresse', W, true, false],
    ['Beinstrecker', W, true, false],
    ['Beinbeuger', W, true, false],
    ['Ausfallschritte (Kurzhantel)', W, true, false, true],
    ['Rumänisches Kreuzheben', W, true, false],
    ['Wadenheben', W, true, false],
    ['Abduktoren-Maschine', W, true, false],
  ],
  Schultern: [
    ['Schulterdrücken', W, true, false],
    ['Kurzhantel-Schulterdrücken', W, true, false, true],
    ['Seitheben (Kurzhantel)', W, true, false, true],
    ['Face Pulls', W, true, false],
  ],
  Arme: [
    ['Bizepscurls (Kurzhantel)', W, true, false, true],
    ['Bizepscurls (Langhantel)', W, true, false],
    ['Hammercurls', W, true, false, true],
    ['Bizepscurls am Kabel', W, true, false],
    ['Trizepsdrücken am Kabel', W, true, false],
    ['French Press', W, true, false],
  ],
  Bauch: [
    ['Crunch-Maschine', W, true, false],
    ['Crunches', N, true, false],
    ['Beinheben hängend', N, true, false],
    ['Plank', N, false, true],
    ['Seitstütz', N, false, true],
  ],
  Cardio: [
    ['Laufband', L, false, true],
    ['Crosstrainer', L, false, true],
    ['Ergometer', L, false, true],
    ['Rudergerät', L, false, true],
    ['Stepper', L, false, true],
  ],
}

/** Stabile ID aus dem Namen, z. B. "seed-kurzhantel-bankdruecken". */
function seedId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `seed-${slug}`
}

export function buildSeedExercises(now = Date.now()): Exercise[] {
  return Object.entries(SEED).flatMap(([category, defs]) =>
    defs.map(([name, load, tracksReps, tracksTime, perDumbbell = false]) => {
      const m = { load, tracksReps, tracksTime }
      return {
        id: seedId(name),
        name,
        category: category as Category,
        note: '',
        isCustom: false,
        archived: false,
        createdAt: now,
        load,
        perDumbbell,
        tracksReps,
        tracksTime,
        chartMetric: defaultChartMetric(m),
        showChart: true,
      }
    }),
  )
}

/**
 * Legt die Startliste genau einmal an. Ein Merker in "meta" verhindert,
 * dass gelöschte Übungen beim nächsten Start wieder auftauchen.
 */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.exercises, db.meta, async () => {
    if (await db.meta.get('seeded')) return
    await db.exercises.bulkPut(buildSeedExercises())
    await db.meta.put({ key: 'seeded', value: Date.now() })
  })
}
