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

## 现有方法的问题

通用 Agent 缺乏专业领域能力，补这个缺口的 Skill 又靠人工构建。

- **通用Agent缺乏专业领域能力**
  - {gray:现在的Coding Agent，例如Claude Code、Codex等，已经可以使用工具、编写代码和完成复杂任务}
  - {gray:但是，}通用任务处理能力!=专业领域任务处理能力{gray:，例如，Agent虽然会写Python，也会搜索文档，但不代表它能够准确分析复杂的金融报表}
  - {gray:因此，}Agent需要借助特定的Skill来补充专业知识和工作流程
- **现有Skill主要依靠人工构建，难以规模化**
  - {gray:开发者需要识别Agent在哪些任务上存在能力缺陷，分析这些缺陷需要什么专业知识，将这些知识和工作流程封装为Skill，根据实际使用效果继续修改Skill}
  - **人工成本高**：{gray:构建Skill需要专业领域知识和大量人工投入}
  - **难以扩展**：{gray:随着Agent需要处理的任务种类增加，很难依赖人工持续构建和维护大量Skill}
  - {red:能不能让Agent不再依赖人工编写Skill，而是从自己的任务执行经验中自动发现、获取和完善Skill？}

## EvoSkill

EvoSkill 迭代分析执行失败，定位能力缺口，生成或修改结构化的 Skill 目录，{red:候选在留出的验证集上择优保留，模型权重不动}。

- **{green:从Frontier中选择一个Skill集}**
  - {green:Skill集 + 验证集准确率}
  - {green:轮询选择}
  - {gray:Frontier容量为k，初始只有一个不带Skill的基础Agent}
- **{blue:跑训练集，发现失败案例}**
- **{blue:决定如何进化Skill集}**
  - {blue:Failure Traces} + {orange:Feedback History}
  - {gray:Skill Proposer看执行轨迹、预测答案和标准答案，诊断失败，给出新建或修改Skill的建议}
- **{blue:真正进化Skill集}**
  - {blue:修改老Skill + 增加新Skill}
  - {gray:Skill Generator把建议落成结构化的Skill目录，只有它能改Skill目录}
- **{blue:跑验证集，验证进化是否正向}**
  - {green:更新Frontier}
  - {orange:更新Feedback History}

## 实验评估

四个 benchmark、多种执行模型上准确率普遍提升，SealQA 上每个执行模型都有提升。

- **准确率**：SealQA 上 Claude Sonnet 4.5 从 24.1% 提到 39.8%，OfficeQA 上 Claude Opus 4.6 从 62.5% 提到 73.9%
  - {gray:FRAMES 和 LiveCodeBench 上有设置几乎没有提升；跨执行模型复用不稳定，用 Kimi K2.5 的经验演化出的 Skill 给 Sonnet 4.5 用，准确率从 24.1% 掉到 8.4%}
- **同样流程只演化 system prompt**：{gray:OfficeQA 61.5% → 62.7%，SealQA 25.8% → 26.4%}，{red:EvoSkill 是 71.2% 和 38.9%}

## 启发

- **失败可以沉淀成可复用、可审计的模块，{orange:而不是只留在日志里}**
- 假设台账和超时后的 postmortem 已经收集了失败信息，可以在上面加一个提名环节：读轨迹和 postmortem，提名新建或修改一条技能
- 提名角色不能自己写，落盘由确定性代码校验，和 curator 的权限设计一致
- 提案、验证分数、是否被采用都进同一份历史，下一轮提案先查历史
- 风险：每次更新都要在留出验证集上重跑候选；跨模型复用可能变负，技能先约束成只对同一类节点生效
