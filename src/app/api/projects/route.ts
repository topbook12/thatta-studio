import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { ensureSchema, getDb } from '@/lib/db'

export const runtime = 'nodejs'
export const maxDuration = 60

// 2MB limit for the serialized project data (JSON string)
const MAX_DATA_BYTES = 2 * 1024 * 1024

const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'name is required')
    .max(80, 'name must be at most 80 characters'),
  data: z
    .string()
    .max(MAX_DATA_BYTES, 'data must be at most 2MB'),
  // Phase 14 — optional series name (episode grouping in the library)
  series: z
    .string()
    .trim()
    .max(60, 'series must be at most 60 characters')
    .optional(),
})

const cloudUnavailable = () =>
  NextResponse.json(
    {
      error: 'Cloud save is unavailable on this deployment',
      hint: 'The app keeps working offline — projects save on the device.',
    },
    { status: 503 },
  )

export async function GET() {
  const db = getDb()
  if (!db) return cloudUnavailable()

  try {
    await ensureSchema()
    const projects = await db.project.findMany({
      select: {
        id: true,
        name: true,
        series: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
    })
    return NextResponse.json({ projects })
  } catch (error) {
    console.error('[api/projects] GET failed:', error)
    return cloudUnavailable()
  }
}

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400 }
    )
  }

  const parsed = createProjectSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400 }
    )
  }

  const db = getDb()
  if (!db) return cloudUnavailable()

  const { name, data, series } = parsed.data

  try {
    await ensureSchema()
    const project = await db.project.create({
      data: { name, data, ...(series ? { series } : {}) },
      select: {
        id: true,
        name: true,
        createdAt: true,
        updatedAt: true,
      },
    })
    return NextResponse.json({ project }, { status: 201 })
  } catch (error) {
    console.error('[api/projects] POST failed:', error)
    return cloudUnavailable()
  }
}
