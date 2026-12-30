# pi-skill-index

[English](README.md)

精简 [Pi](https://github.com/earendil-works/pi) 发给模型的技能目录。模型仍能看到原有的技能名和文件位置，你可以指定哪些用户技能需要保留完整描述。`/skill:release-notes` 这类手动调用照常可用。

**先看自己的目录能省多少。** 以下命令只临时加载插件，预览时不会请求模型生成回复，也不会把插件加入 Pi 设置。

```sh
pi -e git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0 --no-session -p /skill-index
```

在 Pi 1.12.0 上使用合成技能测试，得到以下输出。

```text
Skill index preview · 41 visible skills · 40 descriptions omitted
14879 → 4847 characters (67.4% smaller)
```

预览只统计技能段，按 JavaScript 字符串长度计算。技能描述和路径长度都会影响结果。示例只衡量提示长度，响应时间、费用和自动选中技能的准确率需要另行评估。

## 安装和使用

已在 Pi 1.12.0 上验证。Pi 直接加载 TypeScript 源码并提供扩展接口，无需构建或安装额外的运行时依赖。

```sh
pi install git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0
pi
```

在 Pi 中输入 `/skill-index` 可以查看压缩前后的数量和长度。使用 `-p` 时，预览会写入标准错误流。预览依据当前的基础提示设置计算，其他扩展仍可能在本插件之后修改本轮提示。

如果用户常说的词只出现在技能描述中，精简后可能漏选。例如用户只提「迁移说明」，模型可能无法联想到 `release-notes`。建议为这类技能保留完整描述。下面两条命令分别用于保留指定描述和单次恢复 Pi 原目录，适合在新会话里对照同一个任务。

```sh
pi --skill-index-keep release-notes,api-guide
pi --no-skill-index
```

也可用环境变量 `PI_SKILL_INDEX_KEEP` 保存偏好。填入完整技能名，多个名称用英文逗号分隔。命令行参数优先。需要确保调用某个技能时，可在 Pi 中输入 `/skill:release-notes`。保留描述不会让仅限手动调用的技能出现在目录里。

卸载时使用与安装时相同的来源，然后新开会话。

```sh
pi remove git:github.com/Nirvana-Jie/pi-skill-index@v0.1.0
```

## 修改范围

| 技能来源 | 模型能看到的内容 |
| --- | --- |
| Pi 自动发现的用户技能 | 名称和绝对路径 |
| 指定保留描述的用户技能 | 名称、路径和完整描述 |
| 项目、插件包和其他来源 | 名称、路径和完整描述 |
| 设置了 `disable-model-invocation: true` 的技能 | 目录中隐藏，仍可通过命令调用 |

插件依据 Pi 提供的来源信息判断，在 `before_agent_start` 事件中只替换结构化提示里的 `skills` 段。每行一个 JSON 数组，顺序保持不变。技能文件、工具声明和原有命令保持原样，技能正文仍按需读取。

如果已有扩展提供了技能段、使用了自定义或强制系统提示、无法直接使用 `read`，或没有可进一步缩短的目录，插件会沿用 Pi 原来的提示。建议用新会话对比长度，历史消息可能仍包含之前的目录。

**隐私说明**　插件本身不发起网络请求，也不写文件。预览只显示数量和长度。正常对话时，和 Pi 默认行为一样，模型服务商仍可能收到技能名、文件绝对路径和保留的描述。插件不提供对话脱敏功能。

## 复现实验

使用 Node.js 22.19 或更高版本，确保终端能找到 `pi`。在仓库中运行以下命令，测试会通过 npx 使用固定版本的 Vitest。

```sh
npm test -- --reporter=verbose
```

测试在临时用户目录中生成 40 个用户技能、1 个项目技能和 1 个仅限手动调用的技能。本机模拟服务接收 Pi 实际组装的请求并返回固定响应。测试会对比预览与请求中的技能目录，还会验证安装、卸载、手动调用、工具声明、配置覆盖和连续两轮对话。无需模型账号。首次运行可能需要下载 Vitest。
