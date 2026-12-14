[[Meridian]] [[Mission control]]

# Devin sessions 2026-10 pt2

## 2026-10-18
- 1f98ea05: The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki…

<details><summary>1f98ea05 session excerpt</summary>

1. Request and Intent:

   The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Previous phases established:
   - Inventory of the Unreal Engine installation, executable, packages, and strings.
   - A data dictionary from reflected executable metadata.
   - Approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Recovery and decoding of shipped `Content.db` and `Instance.db`.
   - Research answers from decoded content records.
   - Reusable location-finding and marker-extraction tooling.
   - Sarducaa maps with coordinates and…

</details>

## 2026-10-19
- fbf9574c: The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki…

<details><summary>fbf9574c session excerpt</summary>

1. Request and Intent:

   The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Previous phases established:
   - Inventory of the Unreal Engine installation, executable, packages, and strings.
   - A data dictionary from reflected executable metadata.
   - Approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Recovery and decoding of shipped `Content.db` and `Instance.db`.
   - Research answers from decoded content records.
   - Reusable location-finding and marker-extraction tooling.
   - Sarducaa maps with coordinates and…

</details>
- 119e912c: The overarching objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki…

<details><summary>119e912c session excerpt</summary>

1. Request and Intent:

   The overarching objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained offline/static against installed game files. No live-service probing, process attachment, runtime memory reading, DLL injection, anti-cheat modification, or other live-service interaction was performed.

   Previous work established:
   - Inventory of the Unreal Engine installation, executable, packages, and strings.
   - A data dictionary from reflected executable metadata.
   - Approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Recovery and decoding of shipped `Content.db` and `Instance.db`.
   - Research answers from decoded content records.
   - Reusable location-finding and marker-extraction tooling.
   -…

</details>
- 38625b0d: what drops iron wool and where are these creatures, specifically on sarducca

<details><summary>38625b0d session excerpt</summary>

what drops iron wool and where are these creatures, specifically on sarducca

</details>

## 2026-10-20
- 3391cb35: Overall request: The user initially asked, “what drops iron wool and where are these creatures, specifically on sarducca”. The intended…

<details><summary>3391cb35 session excerpt</summary>

1. Request and Intent:

   Overall request: The user initially asked, “what drops iron wool and where are these creatures, specifically on sarducca”. The intended goal was to identify the creature(s) that yield the material, explain the acquisition method, and determine whether those creatures exist on Sarducaa/Sarducca, including practical alternatives or locations.

   Evolution:
   - The assistant inspected the local Mortal Online 2 decompilation workspace instead of answering from general knowledge.
   - The user later corrected the material name from ironwool to “ironfur*”.
   - The investigation then shifted to ironfur sources and Sarducaa creature data, including:
     - Material records and lore entries.
     - Butchery/loot behavior.
     - Sarducaa spawners.
     - Creature taming/domination requirements.
     - Zoology skill references.
   - The latest active work was extracting and interpreting Sarducaa creature fields, especially tame/dominate requirements, pet levels, pet points, mountability, XP, family skills, and relevant zoology lore. No final ironfur-specific answer had yet been delivered after the correction.

2. Key Concepts and Values:

   Workspace and files:
   - Workspace: `C:\Users\thoma\Documents\mysploit`
   - Important evidence database: `C:\Users\thoma\Documents\mysploit\evidence\Content.decoded.db`
   - Related databases:
     - `evidence\Content.db`
     - `evidence\Instance.db`
     - `evidence\Instance.decoded.db`
     -…

</details>
- 2dc57b7f: Overall objective: The user is investigating Mortal Online 2 data, especially Sarducaa-specific creatures, materials, pets, crafting,…

<details><summary>2dc57b7f session excerpt</summary>

1. Request and Intent:

   Overall objective: The user is investigating Mortal Online 2 data, especially Sarducaa-specific creatures, materials, pets, crafting, vendors, books, loot, and equipment, using a local decompilation/database workspace. The recurring goal is to extract authoritative game mechanics and practical acquisition routes from decoded content rather than relying only on general knowledge.

   The conversation began with the user asking what drops iron wool and where the relevant creatures are on Sarducaa. The material was later corrected to “ironfur.” The investigation expanded into:
   - Ironfur/ironwool material records, creature drops, butchery, and Sarducaa availability.
   - Sarducaa animals, taming/domination requirements, Zoology, pet points, Creature Control, Advanced Creature Control, Herding, mountability, XP, and family lore.
   - Ratzar eggs, hatching, larva progression, and adult castes.
   - Platybelodon pet equipment.
   - Belrim-only books and the meaning of Opus House Construction.
   - Trinket luck effects, especially “Trinket Effect Luck” versus rare/gem/skill luck.
   - Multiverse Lore, Ether Lore, Ether Portals, Sarducaa sources, and requirements for entering/leaving Etherworld.
   - Best crafted one-handed hammers, especially Pash’s Sarducaan Cudgel.
   - Situational comparisons for daggers, one-handed swords, two-handed swords, and one-handed hammers, including Sarducaan variants.
   - Sarducaan hammer trader options.
   - Most…

</details>

## 2026-10-21
- 8f0a1aaf: Overall objective: The user is investigating Mortal Online 2’s decoded client/game data to obtain authoritative, practical information…

<details><summary>8f0a1aaf session excerpt</summary>

1. Request and Intent:

   Overall objective: The user is investigating Mortal Online 2’s decoded client/game data to obtain authoritative, practical information about Sarducaa-specific creatures, materials, pets, crafting, vendors, books, loot, equipment, skills, NPCs, and map locations. The intended end-state is a reliable reference derived from local binary/database reverse engineering rather than only general community knowledge.

   The investigation evolved through these requests:
   - Identify what creatures drop iron wool/ironfur and where they occur on Sarducaa.
   - Investigate Sarducaa creatures, butchery, taming/domination, Zoology, Creature Control, Advanced Creature Control, Herding, pet points, mountability, XP, and family lore.
   - Investigate Ratzar eggs, hatching, larval stages, and adult castes.
   - Determine Platybelodon pet equipment.
   - Identify Belrim-only books and explain “Opus House Construction.”
   - Explain trinket luck, distinguishing Trinket Effect Luck from rare-item, gem, and skill luck.
   - Investigate Multiverse Lore, Ether Lore, Ether Portals, Sarducaa sources, and requirements for entering/leaving Etherworld.
   - Compare crafted one-handed hammers, especially Pash’s Sarducaan Cudgel.
   - Compare daggers, one-handed swords, two-handed swords, one-handed hammers, and Sarducaan weapon variants.
   - Identify Sarducaan hammer trader options.
   - Explain how to obtain the War Club and Risar gear on Sarducaa.
   - Break down the…

</details>
- 35f746d1: Overall objective: Investigate decoded Mortal Online 2 client/game data to build an authoritative, practical reference for…

<details><summary>35f746d1 session excerpt</summary>

1. Request and Intent:

   Overall objective: Investigate decoded Mortal Online 2 client/game data to build an authoritative, practical reference for Sarducaa-specific creatures, materials, pets, crafting, vendors, books, loot, equipment, skills, NPCs, and map locations. The motivation is to rely on local reverse-engineered binary/database evidence rather than uncertain community knowledge. The intended end-state is a usable Sarducaa map/reference with verified or clearly caveated locations and source data.

   The investigation has covered:
   - Iron wool/ironfur creature drops and Sarducaa locations.
   - Sarducaa creature families, butchery, taming/domination, Zoology, Creature Control, Advanced Creature Control, Herding, pet points, mountability, XP, and lore.
   - Ratzar eggs, hatching, larval stages, and adult castes.
   - Platybelodon pet equipment.
   - Belrim-only books, including “Opus House Construction.”
   - Trinket luck versus rare-item, gem, and skill luck.
   - Multiverse Lore, Ether Lore, Ether Portals, Sarducaa sources, and Etherworld entry/exit requirements.
   - Crafted one-handed hammers, especially Pash’s Sarducaan Cudgel.
   - Daggers, one-handed swords, two-handed swords, one-handed hammers, and Sarducaan weapon variants.
   - Sarducaan hammer-trader options.
   - War Club and Risar gear acquisition on Sarducaa.
   - Sprinting skill speed contribution and stamina-drain behavior.
   - Potential glitches, exploits, unreachable test content, vendor…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-10]]
- [[Devin sessions 2026-09 pt17]]
- [[Devin sessions 2026-11]]
- [[Mission control]]
- [[Meridian]]
