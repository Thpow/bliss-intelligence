[[Meridian]] [[Mission control]]

# Devin sessions 2026-10

## 2026-10-17
- 3e95ad53: reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis…

<details><summary>3e95ad53 session excerpt</summary>

reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis C:\Program Files (x86)\Steam\steamapps\common\Mortal Online 2

using the source code to answer questions

</details>
- 451902d8: Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community…

<details><summary>451902d8 session excerpt</summary>

1. Request and Intent:

   Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was: “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system capable of answering questions such as:
   - Where a librarian or other vendor sells a specific item.
   - What a particular loot table contains.
   - Which points of interest are near a location.
   - Whether one elephant or other mount can use another mount’s equipment.
   - Mechanics and wiki claims involving damage, crafting, skills, taming, mounts, loot, vendors, and locations.

   The user later explicitly broadened the scope to include reverse engineering both the client and “server to an extent,” while accepting that authoritative server logic may not be present locally. They also instructed that the running client must not be interacted with in a way that violates terms of service or law: “dont do anything which would be against tos or illegal to the live running service.” Static offline analysis was chosen instead.

   Request evolution:
   - Initial phase: inspect the installed game, identify engine/binaries/assets, and build an evidence index.
   - Data dictionary phase: create “a basic data dictionary based on the…

</details>
- 5b672f0f: Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community…

<details><summary>5b672f0f session excerpt</summary>

1. Request and Intent:

   Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system that can answer questions about vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later broadened the scope to include reverse engineering both the client and “server to an extent,” while accepting that authoritative server logic may not be present locally. They explicitly required that the running client not be interacted with in a way that violates terms of service or law: “dont do anything which would be against tos or illegal to the live running service.” Work has therefore remained static/offline: no process attachment, runtime memory reading, DLL injection, anti-cheat changes, or live-service probing.

   The work evolved through these phases:
   - Inventory the installed game, executable, Unreal assets, packages, and strings.
   - Build a data dictionary from the binary’s reflected metadata.
   - Recover approximate native pseudocode for selected gameplay paths, including equipment checks, vendor lists, loot…

</details>

## 2026-10-18
- 3486dcfd: Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community…

<details><summary>3486dcfd session excerpt</summary>

1. Request and Intent:

   Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system capable of answering questions about vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later broadened the scope to include reverse engineering the client and “server to an extent,” while explicitly requiring that the live client/service not be interacted with in a way that violates terms of service or law: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline: no process attachment, runtime memory reading, DLL injection, anti-cheat changes, or live-service probing.

   Major phases completed:
   - Inventory the installed game, executable, Unreal assets, packages, and strings.
   - Build a data dictionary from reflected metadata in the executable.
   - Recover approximate native pseudocode for selected gameplay paths, including equipment checks, vendor lists, loot handling, and database loading.
   - Locate and decode the shipped `Content.db` and…

</details>
- 31b677e0: Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community…

<details><summary>31b677e0 session excerpt</summary>

1. Request and Intent:

   Overall objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system that can answer questions about vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later broadened the scope to include reverse engineering the client and “server to an extent,” while explicitly requiring that the live client/service not be interacted with in a way that violates terms of service or law: “dont do anything which would be against tos or illegal to the live running service.” All work has remained static/offline against installed game files: no process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing.

   Major completed phases:
   - Inventoried the installed Unreal Engine game, executable, packages, and strings.
   - Built a data dictionary from reflected metadata in the executable.
   - Recovered approximate native pseudocode for selected gameplay paths, including equipment checks, vendor lists, loot handling, and database loading.
   - Located and decoded…

</details>
- 0b92437d: Enduring objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community…

<details><summary>0b92437d session excerpt</summary>

1. Request and Intent:

   Enduring objective: The user wants to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system for vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later broadened the scope to include reverse engineering the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed game files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Major completed or partially completed phases:
   - Inventoried the installed Unreal Engine game, executable, packages, and strings.
   - Built a data dictionary from reflected metadata in the executable.
   - Recovered approximate native pseudocode for selected gameplay paths, including equipment checks, vendor lists, loot handling, and database loading.
   - Located and decoded shipped `Content.db` and `Instance.db`.
   - Answered research questions from decoded…

</details>
- 02536207: Enduring objective: reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information.…

<details><summary>02536207 session excerpt</summary>

1. Request and Intent:

   Enduring objective: reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Previous phases completed or partially completed:
   - Inventoried the Unreal Engine installation, executable, packages, and strings.
   - Built a data dictionary from reflected metadata in the executable.
   - Recovered approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Located and decoded shipped `Content.db` and `Instance.db`.
   - Answered research questions from decoded content records.
   - Investigated how to recover world locations for database…

</details>
- 7fdc5724: The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki…

<details><summary>7fdc5724 session excerpt</summary>

1. Request and Intent:

   The enduring objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Earlier phases established:
   - Inventory of the Unreal Engine installation, executable, packages, and strings.
   - A data dictionary from reflected executable metadata.
   - Approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Recovery and decoding of shipped `Content.db` and `Instance.db`.
   - Research answers from decoded content records.
   - Reusable location-finding and marker-extraction tooling.
   - Sarducaa maps with coordinates and…

</details>
- 07c972cb: The overarching objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki…

<details><summary>07c972cb session excerpt</summary>

1. Request and Intent:

   The overarching objective is to reverse engineer Mortal Online 2 sufficiently to understand its mechanics and fact-check community wiki information. The original request was to “reverse engineer the binary of this game into source code to better understand the game and fact check numbers on various community wikis … using the source code to answer questions.” The intended end state is a local, searchable research system covering vendors, loot tables, locations, points of interest, mounts, equipment compatibility, damage, crafting, skills, taming, and related mechanics.

   The user later expanded the scope to include the client and “server to an extent,” while explicitly requiring: “dont do anything which would be against tos or illegal to the live running service.” Work has remained static/offline against installed files. No process attachment, runtime memory reading, DLL injection, anti-cheat modification, or live-service probing has been performed.

   Earlier phases established:
   - An inventory of the Unreal Engine installation, executable, packages, and strings.
   - A data dictionary from reflected executable metadata.
   - Approximate native pseudocode for equipment checks, vendor lists, loot handling, and database loading.
   - Recovery and decoding of shipped `Content.db` and `Instance.db`.
   - Research answers from decoded content records.
   - Reusable location-finding and marker-extraction tooling.
   - Sarducaa maps with coordinates…

</details>

<!-- related -->
## Related
- [[Devin sessions 2026-10 pt2]]
- [[Devin sessions 2026-09 pt17]]
- [[Devin sessions 2026-09 pt12]]
- [[Mission control]]
- [[Desk architecture]]
