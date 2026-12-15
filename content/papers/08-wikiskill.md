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

Agent skill 把指令、脚本和资源打包成一个文件系统目录，里面是带元数据和流程说明的 `SKILL.md`，不改模型参数就给 Agent 补上领域里的流程知识。

- **因为是文件，它可审计、可跨 Agent 复用，也能渐进披露**
- **手写 skill 要预先猜 Agent 会缺什么**
- 近来的工作让 Agent 在训练任务上跑，分析成功和失败的轨迹，再回头改技能

## 问题

技能演化里，{red:学到的东西没有沉淀成一个能反复查阅的地方}。

- {gray:例如在 ALFWorld 上，Agent 反复把东西拿起来、查看、再放回原处，维护者把这个循环记成一个 pattern}
- {gray:提案者第一轮提的技能 goal-directed-action 太抽象，验证分数没涨，被拒了}
- {red:这次被拒的提案和理由要是没留下来，下一轮很可能再提一个同样抽象的技能}

## 现有方法的局限

三类做法都试图把历史留住，留住的不是一份独立、持续演化的知识。

- **EvoSkill**：{gray:历史是扁平的提案及其评估结果}
- **Trace2Skill**：{gray:教训直接写进技能}
- **SkillOpt**：{gray:反馈绑在单个技能文档的编辑上}
- 三者共用同一个外层循环：{gray:跑 rollout、分析轨迹、提修改、用验证集把关}
- {red:某个错误是否跨多轮反复出现、被拒的提案为什么被拒，散在各自的优化产物里}

## WikiSkill

在原始经验和可执行技能之间加一层 wiki，工作区分三层。

- **raw**：{green:不可变的执行轨迹}
- **wiki**：{green:结构化知识，跨迭代累积，从不重置}
- **skills**：{blue:当前生效的技能，可以回滚}
- 每一轮四个角色
  - **Inference Agent**：{gray:用当前技能跑训练任务，训练时不给它读 wiki}
  - **Wiki Maintainer**：{gray:抽样成功和失败轨迹做根因分析，写 pattern 页面，更新演化日志}
  - **Skill Proposer**：{gray:先读索引和 skill-impact.md，再按需读 pattern 页面和原始轨迹，每轮只提一个原子提案}
  - **验证集评估**：{gray:涨分才接受，否则回滚技能}
- {orange:回滚只回滚技能，wiki 永远保留}
- 外层 harness 每轮把提案的 diff、验证分数和接受与否写进 skill-impact.md，下一轮提案者先读它

## 实验评估

- 五个 benchmark（LiveMath、SealQA、SpreadsheetBench、OfficeQA、ALFWorld）× 五个模型，三次独立进化取平均
- 五个模型上的平均分都最高，比各自最强的对手高 3.3 到 {orange:12.0} 个点
- 带技能的较小模型还能超过不带技能的较大模型
- 消融：提案者读 wiki，平均分从 48.7% 涨到 63.7%；执行方在训练时也读，反而降到 60.9%

## 启发

- 经验要编译成持久、可累积、失败也不丢的知识，被拒的提案和理由是其中最值钱的部分
- 回滚只回滚产物，不回滚知识，这条边界让失败也能留下痕迹
- 放到 MetaInfer 上：假设台账和事件日志可以再加一层 pattern 页面，把失败轨迹和超时善后的结论压进去
- 物化后继节点前先查一份提案被拒记录，被否决过的提案不再重复提名，这和只能提名、不能执行的权限设计一致
- 前提是 pattern 页面必须压得进专家上下文预算；执行方读到全局台账会让轨迹变得没信息量
