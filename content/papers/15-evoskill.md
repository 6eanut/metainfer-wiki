---
title: EvoSkill：让 Agent 从失败经验里自动长出技能
en: EvoSkill: Automated Skill Discovery for Multi-Agent Systems
order: 15
date: 2026-11-16
venue: COLM 2026
link: https://arxiv.org/abs/2603.02766
linkLabel: arXiv 2603.02766
summary: EvoSkill 让 Agent 分析自己的执行失败、提出并生成结构化的技能目录，在留出验证集上择优保留，在四个 benchmark 上大幅提升准确率，并且明显好于演化 prompt。
tags: Agent Skill, 自我改进, 论文
---

## 背景

Claude Code、Codex 这类 coding agent 已经能写代码、执行代码、调外部工具，成了通用的问题求解器。但通用能力不等于专业领域能力：Agent 会写 Python、会搜文档，不代表它能准确分析一份复杂的金融报表。Agent Skills 就是补这个缺口的，把指令、脚本和资源打包成可复用的模块，Agent 按需加载；格式是一个目录，里面是带元数据和流程说明的 SKILL.md。

## 问题

这些 Skill 现在基本都是人手写的。开发者要先看出 Agent 在哪些任务上缺能力，想清楚补什么专业知识，把它封装成 Skill，再按实际效果修改。这既需要领域知识，又需要大量人工投入，任务种类一多就很难持续维护，Agent 的能力扩展卡在人工上。

## 现有方法怎么解决

自动化的路线主要是进化式优化。AlphaEvolve 用一组 LLM 演化整个代码库；GEPA 在 DSPy 里用反思式变异和 Pareto 选择演化 prompt；Feedback Descent 把文本反馈形式化成一个优化框架，维护一个 top 候选的 frontier 和反馈历史。Skill 一侧也有并行工作：SkillOpt 由一个 optimizer 模型对单个技能文档做增删改，GSkill 用 GEPA 的机制为某个仓库演化出一份 SKILL.md。

## 现有方法的不足

这些方法演化的对象是 prompt、代码或整个 Agent 配置。EvoTest 在每个 episode 之后演化 prompt、记忆和工具例程，但结果绑在那个 Agent 实例上，别的任务和 Agent 用不上。Skill 本身模块化、可按需加载、可跨 Agent 复用，却没人从执行失败里自动生长出一个技能库；SkillOpt 和 GSkill 也只在单个文档或单个仓库上精修。

## 论文的方法

EvoSkill 把 textual feedback descent 用到技能发现上，三个角色分工。Executor 用当前技能集跑训练样例；Skill Proposer 看执行轨迹和标准答案，诊断失败、找出能力缺口，给出「新建一个技能」或「改一个已有技能」的建议；Skill Generator 把建议落成结构化的技能目录。只有 Generator 能写技能目录，标准答案只用于诊断失败，不进生成的技能。循环是这样的：维护一个容量为 k 的 frontier，每轮按轮询顺序选一个父程序，跑训练集挑出得分低于阈值的失败样例，Proposer 结合失败和累积的反馈历史出提案，Generator 改出候选，候选在留出验证集上打分，超过 frontier 里最差的那个就替换它，否则丢弃；提案、验证分数和取舍结果都追加进反馈历史，下一轮提案先看这段历史。

## 实验与结果

实验在 OfficeQA、SealQA、FRAMES、LiveCodeBench 四个 benchmark 上做，执行模型覆盖 Claude、Gemini、Kimi 和 gpt-oss，Proposer 和 Generator 固定用同一个大模型，对照是把同一套流程改成只演化 system prompt 的版本。EvoSkill 生成的技能在四个 benchmark 上都明显提高准确率，SealQA 上 Claude Sonnet 4.5 从 24.1% 提到 39.8%，而只演化 prompt 的版本提升很小。学到的技能能直接迁移到别的任务上，但跨执行模型复用的效果不一致：有的经验对所有被测模型都有正收益，有的换给别的模型用反而变差。

## 对 MetaInfer 的启发

最值得借鉴的是让失败沉淀成可复用、可审计的模块。MetaInfer 的假设台账和 gc 的 postmortem 已经收集了失败信息，可以在这之上加一个类似 Proposer 到 Generator 的环节：worker 失败后由一个低频角色读轨迹和 postmortem，提名「新建或修改一条技能」，再由确定性代码校验后落盘，提名角色不能自己写，和 curator 的权限设计一致。反馈历史对应 MetaInfer 的事件日志和 causeId：提案、验证分数、是否被采用都进同一份历史，下一轮提案先查历史。风险有两处：每次更新都要在留出验证集上重跑候选，开销不小；跨模型复用可能变负，所以技能库最好先约束成只对同一类节点生效。
