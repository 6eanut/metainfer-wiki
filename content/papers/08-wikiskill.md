---
title: WikiSkill：把 Agent 的经验编译成一份持续累积的知识库
en: WikiSkill: Compiling Agent Experience into Persistent Knowledge for Skill Evolution
order: 8
venue: arXiv 2026
link: https://arxiv.org/abs/2608.27454
linkLabel: arXiv 2608.27454
summary: WikiSkill 在执行轨迹和技能之间加了一层永不重置的 wiki，让每一轮技能演化都建立在累积的知识之上，在五个 benchmark 和五个模型上都好于现有的技能演化方法。
tags: Agent Skill, 经验沉淀, 论文
---

## 背景

Agent skill 把指令、脚本和资源打包成一个文件系统目录，里面是带元数据和流程说明的 SKILL.md，不改模型参数就能给 Agent 补上领域里的流程知识。因为是文件，它可审计、可跨 Agent 复用，也能渐进披露。手写 skill 要预先猜 Agent 会缺什么，所以近来的工作让 Agent 在训练任务上跑，分析成功和失败的轨迹，再回头改技能。

## 问题

技能演化里，学到的东西没有沉淀成一个能反复查阅的地方。例如在 ALFWorld 上，Agent 反复把东西拿起来、查看、再放回原处，维护者把这个循环记成一个 pattern，提案者第一轮提的技能 goal-directed-action 却太抽象，验证分数没涨，被拒了。这次被拒的提案和理由要是没留下来，下一轮很可能再提一个同样抽象的技能。

## 现有方法怎么解决

三类做法都试图把历史留住，留法各不相同。EvoSkill 维护一份提案及其评估结果的累积历史；Trace2Skill 从执行轨迹里提取教训，合并成对技能的更新；SkillOpt 用被拒编辑的反馈，加上按 epoch 给出的 meta guidance。三者共用同一个外层循环：跑 rollout、分析轨迹、提修改、用验证集把关。

## 现有方法的不足

它们留住的不是一份独立、持续演化的知识。EvoSkill 的历史是扁平的提案结果，Trace2Skill 的教训直接写进技能，SkillOpt 的反馈绑在单个技能文档的编辑上。某个错误是否跨多轮反复出现、被拒的提案为什么被拒，这些信息都散在各自的优化产物里，下一轮提案者要么看不到，要么得重新从轨迹里翻。

## 论文的方法

WikiSkill 在原始经验和可执行技能之间加了一层 wiki。工作区分三层：raw 存不可变的执行轨迹；wiki 存结构化知识，跨迭代累积、从不重置；skills 存当前生效的技能，可以回滚。每一轮四个角色：Inference Agent 用当前技能跑训练任务，训练时不给它读 wiki；Wiki Maintainer 抽样成功和失败轨迹做根因分析，写 pattern 页面并更新演化日志；Skill Proposer 是一个 ReAct agent，先读索引和 skill-impact.md，再按需读 pattern 页面和原始轨迹，每轮只提一个原子提案，新建或增量修改一个技能；最后在验证集上评估，涨分才接受，否则回滚技能。关键在于回滚只回滚技能，wiki 永远保留：外层 harness 每轮把提案的 diff、验证分数和接受与否写进 skill-impact.md，下一轮提案者先读它，不会重复提被拒过的方案。

## 实验与结果

实验覆盖 LiveMath、SealQA、SpreadsheetBench、OfficeQA、ALFWorld 五个 benchmark 和五个不同的模型，对手是 Trace2Skill、EvoSkill、SkillOpt 和不带技能的基线，三次独立进化取平均。WikiSkill 在五个模型上的平均分都最高，最多比各自最强的对手高 12.0 个点，带技能的较小模型还能超过不带技能的较大模型。技能可以跨模型迁移，但并不总是正面的；消融显示让提案者读 wiki 明显涨分，让执行方在训练时也读反而变差。

## 对 MetaInfer 的启发

最值得借鉴的是 wiki 这一层：把经验编译成持久、可累积、失败也不丢的知识。MetaInfer 的假设台账和事件日志已经是雏形，可以加一个类似 Wiki Maintainer 的低频角色，把 worker 的失败轨迹和 gc 的 postmortem 压成 pattern 页面，L1 lead 物化后继节点前先查一份 skill-impact 式的记录，被否决过的提案不再重复提名，这和 curator 只能提名、不能执行的权限设计一致。前提和风险有两处：论文里 wiki 只增不剪，而 MetaInfer 专家上下文只有 12 KB 预算，pattern 页面必须压得进 payload；另外执行方读到 wiki 会让轨迹变得没信息量，所以 worker 不该读到全局台账。
