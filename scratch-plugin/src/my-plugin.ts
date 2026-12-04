import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'

export const name = 'greet-tool'
export const inject = ['tools']

export const Config = z.object({
  greeting: z.string().default('Hello'),
})

export function apply(ctx: Context, config: z.output<typeof Config>) {
  const tool = defineTool({
    name: 'greet',
    description: 'Greet someone by name.',
    parameters: {
      name: { type: 'string', required: true, description: 'The name to greet' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      return `${config.greeting}, ${args.name}!`
    },
  })
  ctx.effect(() => ctx.tools.register(tool))
}
