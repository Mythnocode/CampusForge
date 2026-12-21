// CLI bridge for the campus generator: `node mcp/generator-cli.mjs --request file.json`
// Emits machine-readable lines (@@STEP / @@RESULT) plus human-readable progress.
import fs from 'node:fs'
import path from 'node:path'
import {runGeneration} from './generator.mjs'

function parseArgs(argv) {
  const a = {}
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--bridge') { a.bridge=argv[++i];a.request=a.bridge;a.json=true }
    else if (k === '--request') a.request = argv[++i]
    else if (k === '--name') a.name = argv[++i]
    else if (k === '--campus') a.campus = argv[++i]
    else if (k === '--image') a.referenceImage = argv[++i]
    else if (k === '--replace') a.replace = true
    else if (k === '--no-visual') a.visual = false
    else if (k === '--fresh') a.fresh = true
    else if (k === '--json') a.json = true
    else if (k === '--help') a.help = true
  }
  return a
}
const args = parseArgs(process.argv.slice(2))
if (args.help) {
  console.log('Usage: node mcp/generator-cli.mjs --name "西安工程大学金花校区" [--campus id] [--image reference.png] [--replace] [--no-visual]')
  process.exit(0)
}
if (args.request) Object.assign(args, JSON.parse(fs.readFileSync(args.request, 'utf8')))
if (!args.name) { console.error('缺少 --name'); process.exit(2) }
try {
  const out = await runGeneration({
    name: args.name, campus: args.campus, replace: !!args.replace, referenceImage: args.referenceImage,
    photos:args.photos===true,visual: args.visual !== false, fresh: !!args.fresh, vision: args.vision === true, maxBuildings: args.maxBuildings,
    log: s => console.log('@@STEP ' + JSON.stringify(s)),
  })
  if (!args.json) {
    console.log('\n  已生成 ' + out.counts.buildings + ' 个地点，' + out.counts.roads + ' 条路段（' + (out.counts.nodes ?? 0) + ' 个节点，' + (out.counts.components ?? 1) + ' 个连通分量）')
    if (out.warnings?.length) for (const w of out.warnings) console.log('  提示：' + w)
    console.log('  [预览地图] ' + out.previewUrl)
    console.log('  [继续优化] /ai 把图书馆向东移动2米  或  /generate ' + out.name + ' ' + out.campus + ' --replace')
    console.log('  [确认创建] ' + (out.created ? '已创建校区 ' + out.campus : out.existing ? '校区已存在 ' + out.campus : out.replaced ? '已重建校区 ' + out.campus : '预览模式（未写入）'))
  }
  if(args.bridge)fs.writeFileSync(args.bridge,JSON.stringify(out))
  console.log('@@RESULT ' + JSON.stringify(out))
  process.exit(0)
} catch (e) {
  if(args.bridge)fs.writeFileSync(args.bridge,JSON.stringify({error:String(e.message||e)}))
  console.log('@@ERROR ' + JSON.stringify({message: String(e.message || e)}))
  process.exit(1)
}
