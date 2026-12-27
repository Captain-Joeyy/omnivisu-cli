# omnivisu

Official zero-dependency JavaScript SDK, CLI, and stdio Model Context Protocol (MCP) server for [OmniVisu](https://omnivisu.com/) — an all-in-one AI video, animation, image, music, and voice studio with 96 model endpoints and transparent upfront credit quotes.

- **Studio**: https://omnivisu.com/
- **Developer Docs**: https://omnivisu.com/developers
- **OpenAPI 3.1 Spec**: https://omnivisu.com/api/openapi.json
- **API Keys**: https://omnivisu.com/settings/apikeys
- **Pricing & Credit Table**: https://omnivisu.com/pricing
- **Support & Bug Reports**: https://omnivisu.com/contact

## OmniVisu Core Tools & Workspaces

| Tool | What it does | Link |
| --- | --- | --- |
| **AI Video Maker** | Generate text-to-video and image-to-video clips across Seedance, Kling, Veo, Wan, MiniMax, Vidu, PixVerse, and Grok | [omnivisu.com/video](https://omnivisu.com/video) |
| **AI Animation Generator** | Create 2D cel-shaded, anime, clay stop-motion, 3D stylized CGI, watercolor, and motion graphics animations | [omnivisu.com/video/ai-animation-generator](https://omnivisu.com/video/ai-animation-generator) |
| **AI Image Maker** | Generate concept art, character sheets, and photoreal frames across FLUX, GPT Image, Seedream, Nano Banana, and Qwen | [omnivisu.com/image](https://omnivisu.com/image) |
| **AI Photo Editor** | Hybrid canvas editor with 0-credit offline Local Studio, Pixel-Lock protection brush, and 8 cloud editing models | [omnivisu.com/image/ai-photo-editor](https://omnivisu.com/image/ai-photo-editor) |
| **AI Image Upscaler** | Upscale photos locally (0 credits) or in the cloud up to Ultra 4K, Ultra 8K, and Natural Photo restoration | [omnivisu.com/image/ai-image-upscaler](https://omnivisu.com/image/ai-image-upscaler) |
| **Video Background Remover** | Remove video backgrounds with Fast Cloud and Pro Hair matting plus 0-credit Backdrop Studio swaps | [omnivisu.com/video/video-background-remover](https://omnivisu.com/video/video-background-remover) |
| **Multi-Shot Studio** | Node-based multi-shot storyboard and continuation canvas for cohesive AI video sequences | [omnivisu.com/studio](https://omnivisu.com/studio) |
| **Seedance 2.6 Hub** | Single-take timeline video workspace running live Seedance 2.5 renders with synchronized native audio | [omnivisu.com/video/seedance-2-6](https://omnivisu.com/video/seedance-2-6) |
| **Kling 4.5 Hub** | Dedicated Kling video generation hub with upfront credit quotes and zero platform watermark | [omnivisu.com/video/kling-4-5](https://omnivisu.com/video/kling-4-5) |
| **AI Christmas Wallpaper Generator** | Phone, desktop, tablet, and ultrawide holiday wallpapers with live Lock-Screen safe-zone preview | [omnivisu.com/image/ai-christmas-wallpaper-generator](https://omnivisu.com/image/ai-christmas-wallpaper-generator) |
| **All AI Tools** | Browse every specialized OmniVisu creative workspace | [omnivisu.com/tools](https://omnivisu.com/tools) |
| **All Video Effects** | Browse viral short-form AI video templates and motion presets | [omnivisu.com/effects](https://omnivisu.com/effects) |
| **MiniMax M4 Guide** | Independent architecture, benchmark, and pricing analysis of MiniMax M4 | [omnivisu.com/blog/minimax-m4](https://omnivisu.com/blog/minimax-m4) |

## Requirements

- Node.js `>= 18`
- Zero third-party runtime dependencies

## Quickstart (CLI)

```bash
# Inspect all supported video, image, music, and voice models (0 credits)
npx omnivisu catalog

# Estimate credits for an image configuration without signing in (0 credits)
npx omnivisu estimate --type image --model gpt-image-2 --ratio 16:9

# Build a pre-filled OmniVisu workbench deep link (add --open to launch your browser)
npx omnivisu workbench --type video --prompt "Golden hour dolly shot across a quiet Tokyo alley"

# View localized pricing plans and permanent credit packs
npx omnivisu pricing

# Verify your Bearer API key and check account credits
export OMNIVISU_API_KEY="sk_ov_your_api_key_here"
npx omnivisu whoami
npx omnivisu credits
```

Or install globally:

```bash
npm install -g omnivisu
```

### API Key Authentication

Public catalog discovery, credit estimation, and workbench deep links require no API key. To call authenticated endpoints (`whoami`, `credits`, signed quotes, and media library), create an `sk_ov_...` key at [https://omnivisu.com/settings/apikeys](https://omnivisu.com/settings/apikeys) and set:

```bash
export OMNIVISU_API_KEY="sk_ov_your_api_key_here"
```

Keys are stored as SHA-256 hashes and immediately return HTTP `401` once revoked.

## Model Context Protocol (MCP) Server

Connect OmniVisu to Claude Desktop, Cursor, Windsurf, or Codex over stdio MCP:

```json
{
  "mcpServers": {
    "omnivisu": {
      "command": "npx",
      "args": ["-y", "omnivisu", "mcp"],
      "env": {
        "OMNIVISU_API_KEY": "sk_ov_your_api_key_here"
      }
    }
  }
}
```

### Exposed MCP Tools

- `get_generation_catalog`: Lists 96 supported video, image, music, and voice models (98 raw descriptors including `modelStates` availability and minimum credits when authenticated).
- `estimate_generation_credits`: Returns a public read-only credit total for any video, image, music, or voice draft.
- `estimate_image_credits`: Returns a settings-only image credit estimate without sending prompt text or files.
- `get_pricing_specs`: Fetches the authoritative credit pricing and limits table from [https://omnivisu.com/pricing.md](https://omnivisu.com/pricing.md).
- `build_workbench_url`: Generates a pre-filled OmniVisu workbench URL (`https://omnivisu.com/?type=...&prompt=...#workspace`).
- `get_account_info`: Verifies `OMNIVISU_API_KEY` and returns the authenticated account profile and plan status.
- `get_credit_ledger`: Reads recent account credit ledger transactions using `OMNIVISU_API_KEY`.

## JavaScript / TypeScript SDK

```js
import {
  getGenerationCatalog,
  estimateGenerationCredits,
  buildWorkbenchUrl,
} from 'omnivisu';

const catalog = await getGenerationCatalog();
const estimate = await estimateGenerationCredits({
  referenceCount: 0,
  request: {
    type: 'image',
    model: 'gpt-image-2',
    aspectRatio: '16:9',
  },
});

console.log(catalog.types.map((t) => `${t.type}: ${t.modelStates.filter((m) => m.supported).length}`));
console.log(estimate);
console.log(
  buildWorkbenchUrl({
    type: 'video',
    prompt: 'Slow aerial pan over misty alpine peaks at sunrise',
  }),
);
```

## REST API & OpenAPI 3.1

- OpenAPI 3.1.0 specification (ChatGPT Actions / Postman / SDK generators): [https://omnivisu.com/api/openapi.json](https://omnivisu.com/api/openapi.json)
- Machine-readable capability overview: [https://omnivisu.com/llms.txt](https://omnivisu.com/llms.txt)
- Full developer documentation: [https://omnivisu.com/developers](https://omnivisu.com/developers)

## License

MIT — see [LICENSE](./LICENSE).
