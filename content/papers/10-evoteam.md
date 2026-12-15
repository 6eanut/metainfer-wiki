---
title: EvoTeam：让多智能体团队的协作经验按适用范围分装
en: EvoTeam: Multi-Agent Collaboration via Evolving Teams
order: 10
venue: arXiv 2026
link: https://arxiv.org/abs/2610.39813
linkLabel: arXiv 2610.39813
summary: EvoTeam 把协作经验装进可复用的团队里，交互规则只在团队内部累积，个人 skill 跟着 Agent 跨团队走，在四个 benchmark 混合进化时六项指标全部领先。
tags: 多智能体, 协作进化, 论文
---

## 背景

LLM 多智能体系统把各有专长的 Agent 组成团队，靠互补分工解决复杂任务。

- **从执行经验里持续变强**：{gray:跑过的任务留下轨迹和评测反馈，系统据此改 prompt、沉淀 skill、调整协作方式}

## 问题

{red:个体变强不等于团队变强}。

- **团队重组被限制在一个共享团队内部**：{gray:不同的任务留不住各自的协作模式}
  - {gray:为 GAIA 组织的团队只协调网页检索和答案综合，拿去跑 LoCoBench 的 PII 匿名化实现任务时没有实现和测试的分工}
  - {gray:file agent 在搜索循环里反复执行 `find` 直到超时}
- **交互规则绑定在特定的职责上**：{red:跨不兼容的上下文复用会引入不合适的交接和停止条件}
  - {gray:诊断类任务上学到的规则「file agent 报告给 planner 然后收尾」被带到实现任务上，系统在写代码之前就结束了}
- **预实验**：{gray:把别的任务的经验带过来继续进化，目标任务上的三项指标都不如只在目标任务上进化，哪怕起始模板是兼容的}

## 现有方法的局限

现有做法在任务变杂之后都会卡住。

- {green:搜索协作结构本身}：{gray:在模块化的设计空间里搜索 planning、reasoning、tool use、memory 的组合，AgentSquare 是代表}
- {blue:用执行经验驱动进化}：{gray:ReCreate 读轨迹和评测反馈改 scaffold，Skill-MAS 把编排知识沉淀成一个可进化的 meta-skill，Meta-Team 用集体经验同时更新 Agent 行为、协作方式和团队组织}
- **共同的问题**：{gray:经验没有按适用范围分装}

## EvoTeam

{red:把经验按适用范围分装}。

- **{green:协作经验留在团队里}**：{gray:每个团队带一段描述和一份候选名单，交互规则只在团队内部累积}
- **{blue:个人 skill 跟着 Agent 走}**：{gray:skill 跨团队复用}
- **Team Selector**：{gray:判断库里有没有团队覆盖当前任务的协作需求，依据是分工、互补角色和验证需要，主题相似不算}
- **Composer**：{gray:库里没有，就由 Composer 从全局 Agent 池里组一个临时团队，跑完再决定能否入库}
- **Chairman**：{gray:从候选名单里招募最小够用的执行团队并拆分子任务，规则作为软指导注入上下文}
- **三个 Reflector**：{gray:执行留下每个 Agent 的推理和工具输出，以及 Agent 之间的交接记录；结束后分别更新团队名单、团队自己的规则和每个 Agent 的 skill}

## 实验评估

四个 benchmark，默认 backbone 是 GPT-5.6-Luna。

- **单个 benchmark 上进化**：{gray:平均分 58.85，六项指标里领先四项；GAIA 上 78.00 对 Meta-Team 的 73.00}
- **混合成一条任务流一起进化**：{orange:六项指标全部第一，平均分 59.58，比 Meta-Team 高 4.03 分}；{gray:Meta-Team 在混合设置下平均分反而下降}
- **跨 backbone**：{gray:换一种模型进化和评测，六种配置全部优于不进化的 MAS；跨 backbone 的分数和同 backbone 相差都在 4 分以内}
- **成本**：{gray:GAIA 和 BeyondSWE DepMig 上分数最高，每任务花费低于 Meta-Team 和 ReCreate}

## 启发

- **经验要按适用范围分装，复用时按协作需求匹配，而不是按主题相近匹配**
- 带着不兼容的经验继续进化，比只在目标任务上进化更差
- 放到 MetaInfer 上：假设台账里的经验条目可以带上适用条件，需要什么分工、谁交接给谁、验证到什么程度
- 临时团队要过准入判断才入库，MetaInfer 里清理专家只提名、由 Host 校验后才落地，分工一致
- 前提是适用性判断由 LLM 现场做，这类判断不能放在关键路径上
