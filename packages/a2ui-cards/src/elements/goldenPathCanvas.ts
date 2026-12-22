export type GoldenPathMode = 'healthy' | 'degraded'

type Point3d = {
  readonly sx: number
  readonly sy: number
  readonly z: number
  readonly r: number
  readonly snag: boolean
}

type RayTip = {
  readonly x: number
  readonly y: number
  readonly originX: number
  readonly originY: number
  readonly isCoral: boolean
  readonly r: number
}

type RandomStep = {
  readonly value: number
  readonly seed: number
}

export function drawGoldenPathCanvas(root: ParentNode | null | undefined, mode: GoldenPathMode, isLight: boolean): number {
  const canvas = root?.querySelector('canvas')
  if (!(canvas instanceof HTMLCanvasElement)) return 0
  const context = canvas.getContext('2d')
  if (context === null) return canvas.getBoundingClientRect().width
  const ctx = context
  const rect = canvas.getBoundingClientRect()
  const width = Math.max(220, Math.round(rect.width || 300))
  const height = Math.max(136, Math.round(rect.height || 152))
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = width * dpr
  canvas.height = height * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const startSeed = mode === 'degraded' ? 42062 : 42088
  const dust = paintDust(width, height, startSeed, isLight)
  if (mode === 'degraded') {
    paintDegraded(width, height, dust.seed, isLight)
    return rect.width
  }
  paintHealthy(width, height, dust.seed, isLight)
  return rect.width

  function paintDust(canvasWidth: number, canvasHeight: number, seed: number, light: boolean): RandomStep {
    const cx = canvasWidth * 0.5
    const cy = canvasHeight * 0.5
    const scale = Math.min(canvasWidth, canvasHeight) * 0.34
    return range(24).reduce<RandomStep>(
      (step) => paintDustPoint(cx, cy, scale, step.seed, light),
      { value: 0, seed },
    )
  }

  function paintDustPoint(cx: number, cy: number, scale: number, seed: number, light: boolean): RandomStep {
    const angle = nextRandom(seed)
    const radius = nextRandom(angle.seed)
    const size = nextRandom(radius.seed)
    const a = angle.value * Math.PI * 2
    const r = (1.18 + radius.value * 0.95) * scale
    ctx.fillStyle = light ? 'rgba(85,93,109,0.32)' : 'rgba(107,116,134,0.32)'
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * r * 1.45, cy + Math.sin(a) * r * 0.85, 1.1 + size.value * 0.8, 0, Math.PI * 2)
    ctx.fill()
    return size
  }

  function paintHealthy(canvasWidth: number, canvasHeight: number, seed: number, light: boolean): void {
    const points = buildHealthyPoints(canvasWidth, canvasHeight, seed)
    paintLattice(points.points, light)
    paintHealthyNodes(points.points, light)
  }

  function paintLattice(points: readonly Point3d[], light: boolean): void {
    ctx.strokeStyle = light ? 'rgba(154,103,0,0.28)' : 'rgba(201,164,75,0.28)'
    ctx.lineWidth = 0.75
    points.forEach((point, index) => {
      paintNearestEdges(points, point, index)
    })
  }

  function paintNearestEdges(points: readonly Point3d[], point: Point3d, index: number): void {
    points.slice(index + 1).reduce((links, other) => {
      if (links >= 3) return links
      const dx = point.sx - other.sx
      const dy = point.sy - other.sy
      if (dx * dx + dy * dy >= 320) return links
      ctx.beginPath()
      ctx.moveTo(point.sx, point.sy)
      ctx.lineTo(other.sx, other.sy)
      ctx.stroke()
      return links + 1
    }, 0)
  }

  function paintHealthyNodes(points: readonly Point3d[], light: boolean): void {
    const gold = light ? '#9A6700' : '#E8C56B'
    const coral = light ? '#DC2626' : '#F87171'
    const ordered = [...points].sort((left, right) => left.z - right.z)
    ordered.forEach((point) => {
      ctx.globalAlpha = point.snag ? 0.98 : Math.min(0.95, 0.42 + (point.z + 1) * 0.32)
      ctx.fillStyle = point.snag ? coral : gold
      ctx.beginPath()
      ctx.arc(point.sx, point.sy, point.snag ? 2.6 : point.r, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.globalAlpha = 1
  }

  function paintDegraded(canvasWidth: number, canvasHeight: number, seed: number, light: boolean): void {
    const cx = canvasWidth * 0.5
    const cy = canvasHeight * 0.5
    const scale = Math.min(canvasWidth, canvasHeight) * 0.34
    const coreX = cx
    const coreY = cy - scale * 0.36
    const rays = buildRays(seed, coreX, coreY, scale)
    paintRays(rays.tips, light)
    paintCore(rays.seed, coreX, coreY, light)
    paintTips(rays.tips, light)
  }

  function paintRays(tips: readonly RayTip[], light: boolean): void {
    const coralEdge = light ? 'rgba(220,38,38,0.52)' : 'rgba(248,113,113,0.55)'
    const goldEdge = light ? 'rgba(154,103,0,0.28)' : 'rgba(201,164,75,0.28)'
    tips.forEach((tip) => {
      ctx.strokeStyle = tip.isCoral ? coralEdge : goldEdge
      ctx.lineWidth = tip.isCoral ? 1.15 : 0.9
      ctx.beginPath()
      ctx.moveTo(tip.originX, tip.originY)
      ctx.lineTo(tip.x, tip.y)
      ctx.stroke()
    })
  }

  function paintCore(seed: number, coreX: number, coreY: number, light: boolean): RandomStep {
    const gold = light ? '#9A6700' : '#E8C56B'
    const coral = light ? '#DC2626' : '#F87171'
    return range(16).reduce<RandomStep>(
      (step, index) => {
        const dx = nextRandom(step.seed)
        const dy = nextRandom(dx.seed)
        const size = nextRandom(dy.seed)
        ctx.fillStyle = index % 3 === 0 ? gold : coral
        ctx.beginPath()
        ctx.arc(coreX + (dx.value - 0.5) * 14, coreY + (dy.value - 0.5) * 10, 1.6 + size.value * 1.2, 0, Math.PI * 2)
        ctx.fill()
        return size
      },
      { value: 0, seed },
    )
  }

  function paintTips(tips: readonly RayTip[], light: boolean): void {
    const gold = light ? '#9A6700' : '#E8C56B'
    const coral = light ? '#DC2626' : '#F87171'
    tips.forEach((tip) => {
      ctx.fillStyle = tip.isCoral ? coral : gold
      ctx.beginPath()
      ctx.arc(tip.x, tip.y, tip.r, 0, Math.PI * 2)
      ctx.fill()
    })
  }
}

function buildHealthyPoints(width: number, height: number, seed: number): { readonly points: readonly Point3d[]; readonly seed: number } {
  const cx = width * 0.5
  const cy = height * 0.5
  const scale = Math.min(width, height) * 0.34
  const yaw = 0.48
  const pitch = 0.28
  return range(82).reduce<{ readonly points: readonly Point3d[]; readonly seed: number }>(
    (state, index) => {
      const next = projectHealthyPoint(state.seed, index, cx, cy, scale, yaw, pitch)
      return { points: [...state.points, next.point], seed: next.seed }
    },
    { points: [], seed },
  )
}

function projectHealthyPoint(
  seed: number,
  index: number,
  cx: number,
  cy: number,
  scale: number,
  yaw: number,
  pitch: number,
): { readonly point: Point3d; readonly seed: number } {
  const uStep = nextRandom(seed)
  const thetaStep = nextRandom(uStep.seed)
  const radStep = nextRandom(thetaStep.seed)
  const sizeStep = nextRandom(radStep.seed)
  const u = uStep.value * 2 - 1
  const theta = thetaStep.value * Math.PI * 2
  const rad = Math.pow(radStep.value, 0.42)
  const x0 = rad * Math.sqrt(1 - u * u) * Math.cos(theta)
  const y0 = rad * u
  const z0 = rad * Math.sqrt(1 - u * u) * Math.sin(theta)
  const cyaw = Math.cos(yaw)
  const syaw = Math.sin(yaw)
  const cpitch = Math.cos(pitch)
  const spitch = Math.sin(pitch)
  const x1 = x0 * cyaw - z0 * syaw
  const z1 = x0 * syaw + z0 * cyaw
  const y2 = y0 * cpitch - z1 * spitch
  const z2 = y0 * spitch + z1 * cpitch
  const persp = 3.2 / (3.8 - z2)
  return {
    seed: sizeStep.seed,
    point: {
      sx: cx + x1 * scale * persp * 1.08,
      sy: cy + y2 * scale * persp,
      z: z2,
      r: (1.2 + sizeStep.value * 1.7) * (0.75 + (z2 + 1) * 0.22),
      snag: index === 12,
    },
  }
}

function buildRays(
  seed: number,
  coreX: number,
  coreY: number,
  scale: number,
): { readonly tips: readonly RayTip[]; readonly seed: number } {
  return range(42).reduce<{ readonly tips: readonly RayTip[]; readonly seed: number }>(
    (state, index) => {
      const next = projectRay(state.seed, index, coreX, coreY, scale)
      return { tips: [...state.tips, next.tip], seed: next.seed }
    },
    { tips: [], seed },
  )
}

function projectRay(
  seed: number,
  index: number,
  coreX: number,
  coreY: number,
  scale: number,
): { readonly tip: RayTip; readonly seed: number } {
  const jitter = nextRandom(seed)
  const length = nextRandom(jitter.seed)
  const tone = nextRandom(length.seed)
  const size = nextRandom(tone.seed)
  const originX = nextRandom(size.seed)
  const originY = nextRandom(originX.seed)
  const spread = (index / 41 - 0.5) * 2.15 + (jitter.value - 0.5) * 0.14
  const len = (0.55 + length.value * 0.72) * scale
  return {
    seed: originY.seed,
    tip: {
      x: coreX + Math.sin(spread) * len * 1.15,
      y: coreY + Math.cos(spread * 0.85) * len * 1.1,
      originX: coreX + (originX.value - 0.5) * 8,
      originY: coreY + (originY.value - 0.5) * 6,
      isCoral: tone.value > 0.28,
      r: 1.4 + size.value * 1.6,
    },
  }
}

function nextRandom(seed: number): RandomStep {
  const stepped = (seed + 0x6d2b79f5) | 0
  const first = Math.imul(stepped ^ (stepped >>> 15), 1 | stepped)
  const mixed = (first + Math.imul(first ^ (first >>> 7), 61 | first)) ^ first
  return { value: ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296, seed: stepped }
}

function range(count: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => index)
}
