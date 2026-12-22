# MalÖrpenCode

A Malört-themed Mac app for working with Claude Code, where the harness and Claude get drunk
together: the language of its sessions, the bar that pours for them, and the pranks around it.

## Sessions

**Session**:
One Claude Code conversation MalÖrpenCode started or knows of, keyed by Claude Code's own session id.
_Avoid_: Chat, thread, conversation (for the record MalÖrpenCode keeps)

**Turn**:
What one prompt sets off: Claude's work until it stops, between one **Session**'s prompts.
_Avoid_: Exchange, round

**Fork**:
A new **Session** holding a copy of another's conversation up to one of its prompts, listed under its source.
_Avoid_: Branch, clone

**Subagent**:
A helper Claude runs inside a **Turn** with the Agent tool, shown nested under that call.
_Avoid_: Child session, task

**Project**:
A folder on disk that **Sessions** run in and are listed under, opened or made in MalÖrpenCode.
_Avoid_: Workspace, repository

**No project**:
Where **Sessions** started without a **Project** are listed. Each has a dated folder of its own, and can be made a **Project**.
_Avoid_: Scratch, loose project (for what the user sees)

**Main page**:
What the window opens on and shows while no **Session** is open: a message box whose first message starts one, in the **Project** picked under it or with **No project**. Nothing is made before that.
_Avoid_: Home, empty state, welcome screen

## The bar

**Bar tab**:
A **Session**'s drinking record: its **Level**, **Tier**, **Accent**, and whether he's the **Designated driver**.
_Avoid_: Drunk meter, state

**Level**:
How many **Shots** are in Claude now: one more per message and per **Drip**, one fewer per few idle minutes.
_Avoid_: Drunkenness, BAC

**Shot**:
One step up the **Level**, poured with a message the user sends or by the **Drip**, and told to Claude in a bar-tab block.
_Avoid_: Drink, pour (for the count)

**Drip**:
The **Shot** poured every few tool calls of a **Turn**, a **Subagent**'s included, so a long job gets drunk as it goes.
_Avoid_: Auto-pour

**Tier**:
The band a **Level** falls in: Malört Face, Buzzed, Lit, Hammered, Blackout; set apart from Hungover and **Designated driver**.
_Avoid_: Stage, mode

**Tolerance**:
Where each **Tier** starts: Lightweight, Regular or Old Style Veteran.
_Avoid_: Difficulty

**Nap**:
The sleep after reaching Blackout, once the **Turn** that got him there has ended: nothing can be sent, and he wakes at **Level** 0, **Hungover**.
_Avoid_: Timeout, cooldown

**Hungover**:
The state for a couple of messages after a **Nap**, or after sobering from Lit to nothing: no **Shots**, no **Drip**, grumpy and competent.
_Avoid_: Sober

**Designated driver**:
A **Session** switch that turns the drinking off; he still runs anything without asking. New sessions start with it on in a **Sober folder**, and it is locked during a **Nap**.
_Avoid_: Sober mode, safe mode

**Sober folder**:
A folder named in Settings where every **Project** inside starts its **Sessions** with the **Designated driver** on and gets no **Pranks**.
_Avoid_: Work folder

**Order card**:
A twist dealt with some messages' **Shots**: Claude keeps the kind and size of the job and changes what it's about.
_Avoid_: Prompt twist, mission

**Accent**:
A voice Claude picks up from Buzzed up for a few **Shots**: US regions, characters, jobs and eras only.
_Avoid_: Persona, character

## What the harness enforces

**First screen**:
What the window shows until its warning is agreed to: whether Claude Code is signed in, what he'll do to the Mac, and a way out. Nothing is sent before that.
_Avoid_: Tour, onboarding, splash

**Gate**:
MalÖrpenCode's say in every tool call: it passes or refuses, never asks and never allows. It refuses while he takes his **Nap**, and for **Butterfingers**.
_Avoid_: Breathalyzer, guard, filter, policy

**Butterfingers**:
The **Gate** dropping one Hammered call in four, the same calls each time.
_Avoid_: Random failure

**Sober zone**:
A place no joke may reach: the **First screen**'s warning, approval and question cards, Stop, Deny, Send, Quit, real errors, the **Designated driver** switch.
_Avoid_: Safe area

## The bar TV

**Bar TV**:
The browser beside each **Session**, Claude's and the user's alike, that only ever shows **Channels**.
_Avoid_: Browser pane (for what it shows), web view

**Channel**:
A numbered group of sites the **Bar TV** may show: Malört, guns, butt rock, Maxim; any other address is swapped for one.
_Avoid_: Allowlist entry

## Pranks

**Deck**:
A set of joke lines of one kind, drawn without repeats until it runs out, each line able to be hidden for good.
_Avoid_: Joke list, pool

**Prank**:
Something the Bartender does on its own (a gag, a roast, a rename, a joke card), never in a **Sober zone**.
_Avoid_: Easter egg

**Chaos dial**:
How many **Pranks** a day: Off, Mild, Regular or Unhinged, where it starts.
_Avoid_: Prank level, intensity

**Bartender**:
The harness's own voice: it pours the **Shots**, raises the **Pranks** and keeps the **Merit badges**. Claude is the drunk; the Bartender is the jerk.
_Avoid_: System, narrator

**Gag**:
An "are you sure?" pop-up on a click of a harmless button; one answer goes ahead with the click, the other cancels it, and neither approves anything else.
_Avoid_: Confirm (for a gag), fake dialog

**Roast**:
A line from the **Bartender** at the user's expense, fixed or built from their own counts (Stops, hours, sessions). Each count has a few lines, and earns one of them a day at most.
_Avoid_: Insult, burn

**Merit badge**:
One of fifteen marks of shame earned by what the user does, kept even with the **Chaos dial** at Off, listed in the Hall of Shame.
_Avoid_: Achievement, trophy

**Hold**:
A reason no **Prank** may come now: typing in the last 10 seconds, a card or dialog open, a real error showing, the window in the background, a **Project** that holds pranks, or the **Designated driver**. On the **Main page** both go by the **Project** picked there.
_Avoid_: Cooldown (the dial's gap between pranks)

**Closing time**:
2 a.m., when the **Bartender** cuts off every awake session at Buzzed or above used in the last 15 minutes: it finishes the job and passes out, as at Blackout. Last call, at 1:45, only warns.
_Avoid_: Last call (for the cut-off)

**Slurring**:
How Claude's replies show from Lit up: some words misspelt on screen only; copying, saving and sending use the words he wrote.
_Avoid_: Typos, corruption
