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

LLM 多智能体系统把各有专长的 Agent 组成团队，靠互补分工解决复杂任务。近来的方向是让系统从执行经验里持续变强：跑过的任务留下轨迹和评测反馈，系统据此改 prompt、沉淀 skill、调整协作方式。

## 问题

个体变强不等于团队变强。预实验里，为 GAIA 组织的团队只协调网页检索和答案综合，拿去跑 LoCoBench 的 PII 匿名化实现任务时没有实现和测试的分工，file agent 在搜索循环里反复执行 find 直到超时；诊断类任务上学到的规则「file agent 报告给 planner 然后收尾」被带到实现任务上，系统在写代码之前就结束了。

## 现有方法怎么解决

现有做法大致分两类。一类把协作结构本身当成搜索对象，在模块化的设计空间里搜索 planning、reasoning、tool use、memory 的组合，AgentSquare 是代表。另一类用执行经验驱动进化：ReCreate 读轨迹和评测反馈改 scaffold，Skill-MAS 把编排知识沉淀成一个可进化的 meta-skill，Meta-Team 用集体执行经验同时更新 Agent 行为、协作方式和团队组织。

## 现有方法的不足

两类做法在任务变杂之后都会卡住。第一，团队重组被限制在一个共享团队内部，要求不同的任务留不住各自的协作模式。第二，交互规则绑定在特定的职责上，跨不兼容的上下文复用会引入不合适的交接和停止条件。后果在数字上也看得到：把别的任务的经验带过来继续进化，目标任务上的三项指标都不如只在目标任务上进化，哪怕起始模板是兼容的。

## 论文的方法

EvoTeam 的思路是把经验按适用范围分装：协作经验留在团队里，个人 skill 跟着 Agent 走。系统维护一个全局 Agent 池和一个团队库，每个团队带一段描述和一份名单。任务到来时 Team Selector 先判断库里有没有团队覆盖它的协作需求，依据是分工、互补角色和验证需要，主题相似不算；没有就由 Composer 从 Agent 池里组一个临时团队，跑完再决定能否入库。选中的团队决定这个任务用哪一组交互规则，Chairman 从候选名单里招募最小够用的执行团队并拆分子任务，规则作为软指导注入上下文。执行留下两类轨迹：每个 Agent 的推理和工具输出，以及 Agent 之间的交接记录；结束后三个 reflector 分别更新团队名单、团队自己的规则和每个 Agent 的 skill。

## 实验与结果

实验在 GAIA、LoCoBench、LOCA-Bench、BeyondSWE 上做，对手包括单 Agent 的 ReAct、不进化的 MAS，以及 OWL、AgentSquare、ReCreate、Skill-MAS 和 Meta-Team，默认 backbone 是 GPT-5.6-Luna，进化和评测都用它。单个 benchmark 上进化时，EvoTeam 多数指标领先，GAIA 上也高于 Meta-Team；这些 benchmark 混成一条任务流一起进化时，它六项指标全部第一，平均分比 Meta-Team 高 4.03 分，而 Meta-Team 在混合设置下比单 benchmark 进化时平均分下降。换成另一种 backbone 进化和评测，结果同样优于不进化的 MAS。它在 GAIA 和 BeyondSWE DepMig 上分数最高，每任务花费却低于 Meta-Team 和 ReCreate。

## 对 MetaInfer 的启发

最值得借鉴的是：经验要按适用范围分装，复用时按协作需求匹配，而不是按主题相近匹配。MetaInfer 的假设台账和专家上下文 payload 里的经验，如果只按主题相似去检索，会犯同样的错；也许可以让台账条目像 EvoTeam 的交互规则那样带上适用条件（需要什么分工、谁交接给谁、验证到什么程度），复用时按条件匹配，这和 claim 必须是可校验的原子谓词并带证据指针是同一个方向。EvoTeam 的临时团队要过 reflection 的准入判断才进团队库，MetaInfer 里 curator 只提名、由 Host 校验后才落地，两边分工一致。前提是 EvoTeam 的适用性判断由 LLM 现场做，MetaInfer 不能把这类判断放在关键路径上。
