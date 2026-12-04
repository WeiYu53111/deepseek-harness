# 08 · 二次开发：在 Web 中加载第一个工具

[阅读目录](README.zh.md) · [上一章](07-web-startup.zh.md)

做一个接收名字并返回问候语的 `greet` 工具。先确认 Cordis 加载了你的插件，再用 Web 会话观察模型调用工具。开始前需要能从当前仓库启动 Web，并在 Web 中选用一个支持工具调用的模型。[Web 启动与调试](07-web-startup.zh.md)

## 1. 创建插件和补丁

从仓库根目录新建 `scratch-plugin/src/my-plugin.ts`。先用官方教程中的最小插件，保留它的加载日志。接着创建 `scratch-plugin/cordis.yml`，按下文填写插件入口的实际绝对路径。Windows 路径可用正斜线。[第一个插件及完整代码](../user/develop/basic/index.zh.md)

```yaml
- insert:
    - id: scratch-hello
      name: 'D:/path/to/deepseek-harness/scratch-plugin/src/my-plugin.ts'
```

`id` 标识插件配置项，`name` 指向要加载的模块。这个补丁可以在启动时叠加到 Web profile 上。

## 2. 启动 Web，验证插件加载

在仓库根目录执行以下命令。如果当前已有 Web 实例占用同一端口，先停止该实例。

```powershell
corepack pnpm dsh web --patch ./scratch-plugin/cordis.yml
```

终端出现 `[hello-plugin] plugin loaded!`，说明 Cordis 已经调用了插件的 `apply(ctx)`。如果使用 VS Code 调试，将启动配置的 `args` 改为 `["web", "--patch", "./scratch-plugin/cordis.yml"]`，再在 `apply(ctx)` 的第一条可执行语句处打断点并按 F5。两种启动方式任选一种。

如果看不到日志，检查启动终端是否有加载错误，以及补丁中的绝对路径是否指向刚创建的文件。

## 3. 注册工具，从页面验证调用

将 `scratch-plugin/src/my-plugin.ts` 替换为下面的实现，沿用同一份补丁并重启。示例改编自[开发一个工具](../user/develop/basic/tool.zh.md)。

```text
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'greet-tool'
export const inject = ['tools']

export function apply(ctx: Context) {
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
      return `Hello, ${args.name}!`
    },
  })
  ctx.effect(() => ctx.tools.register(tool))
}
```

### 启动时注册工具

`import type` 引入用于检查 `ctx` 的类型。`defineTool` 是运行时调用的函数。外层的 `greet-tool` 是 Cordis 插件名，内层的 `greet` 是模型调用时使用的工具名。

`inject = ['tools']` 声明插件依赖工具服务。服务就绪后，Cordis 执行 `apply(ctx)`，创建工具定义并注册它。`register()` 返回取消注册的函数，`ctx.effect()` 让 Cordis 在卸载插件时调用该函数。

### 调用时校验参数、执行并整理结果

`description` 帮助模型选择工具。`parameters` 声明输入对象必须包含字符串字段 `name`。Harness 在执行前校验模型提交的参数，TypeScript 也能从定义推导出 `args.name` 的类型。

当模型传入 `{ name: 'Ada' }` 时，`execute(args)` 返回 `Hello, Ada!`。输出的 `schema` 声明结果是字符串，`render(_args, value)` 将这个结果包装为 `[{ type: 'text', text: 'Hello, Ada!' }]`，供模型读取。`_args` 是本次调用的参数，这个例子只需要第二个参数 `value`。

### 在 Web 会话中验证

可以先在 `ctx.effect()` 所在行打断点，确认启动时注册了工具，再用下面的步骤观察调用时的断点。

打开 Web 并发送 `Use the greet tool to greet Ada.`。在 VS Code 中给 `execute(args)` 打断点。模型发出工具调用时，应该能观察到 `args.name === 'Ada'`，工具结果为 `Hello, Ada!`。只看到模型回复问候语时，以工具调用记录或断点命中确认是否真的执行了工具。

## 4. 插件配置与对象语法

### Zod 怎样校验配置？

Zod 是运行时校验库。`z.object({...})` 描述配置对象，`z.string()` 要求字段是字符串，接着调用 `.default('Hello')` 为缺少的值提供默认值。可以在 Node.js 或 TypeScript 中用 `parse()` 单独观察校验结果。

```text
import { z } from 'zod'

export const Config = z.object({
  greeting: z.string().default('Hello'),
})

Config.parse({ greeting: 'Hi' }) // { greeting: 'Hi' }
Config.parse({})                 // { greeting: 'Hello' }
Config.parse({ greeting: 123 }) // 抛出校验错误
```

练习插件导出的 `Config` 是校验规则。`apply(ctx, config)` 收到校验后的配置数据，`z.output<typeof Config>` 从规则推导出这份数据的 TypeScript 类型。`scratch-plugin/cordis.yml` 在插件条目的 `config` 下设置 `greeting: Hi`，工具的 `execute()` 通过 `config.greeting` 读取前缀。[插件配置说明](../user/develop/basic/config.zh.md)

### 为什么 `greeting` 可以直接写在冒号前？

JavaScript 对象字面量允许用标识符写属性名。解析器把 `{ greeting: 值 }` 中冒号左边的 `greeting` 读作属性键 `"greeting"`，只对冒号右边的表达式求值。因此写校验规则时，无需先声明 `greeting` 变量。

```js
const greeting = 'Hi'

const a = { greeting: 1 }   // 键名是 "greeting"
const b = { "greeting": 1 } // 与 a 的写法等价
const c = { greeting }     // 简写，等价于 { greeting: greeting }
const d = { [greeting]: 1 } // 方括号内求值，键名是 "Hi"
```

### `output.render` 在什么时候执行？

插件加载时，配置规则处理 YAML 中的 `greeting`。调用工具时，模型提供 `name`，`execute()` 用这两个值拼出问候语。`output.schema` 声明返回值为字符串，`render(_args, value)` 接收调用参数和返回值，把字符串包装成模型可读的文本块。例如配置为 `Hi`、参数为 `{ name: 'Ada' }` 时，`value` 是 `'Hi, Ada!'`，文本块是 `{ type: 'text', text: 'Hi, Ada!' }`。

## 5. 把练习换成自己的功能

可以先把问候逻辑换成一个只读业务查询，明确它接收什么参数、返回什么数据，以及查询失败时如何报告。需要让多个工具复用同一套业务逻辑时，再查阅 Cordis 的服务注册和依赖注入。[工具编写参考](../cookbook/adding-a-tool.zh.md) · [Cordis 服务教程](../cordis-tutorial/03-services.zh.md)
