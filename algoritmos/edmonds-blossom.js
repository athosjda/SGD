/* ==========================================================================
   SGD — Emparelhamento Máximo em Grafos Gerais / Edmonds Blossom (1965)
   algoritmos/edmonds-blossom.js

   Encontra um emparelhamento de cardinalidade máxima |M| em grafos gerais
   não direcionados (incluindo grafos não bipartidos com ciclos ímpares)
   via árvores alternantes e contração de flores (blossoms).
   Complexidade: O(|V|³). Requer grafo não direcionado.
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarEdmondsBlossom(adj, nodeIds, findEdgeId) {
        const { cloneObj } = global.SGD.AlgoUtils;

        const match = {};
        nodeIds.forEach((v) => {
            match[v] = null;
        });

        const snapshots = [];

        const getMatchingPairs = () => {
            const seen = new Set();
            const pairs = [];
            nodeIds.forEach((u) => {
                const v = match[u];
                if (v !== null) {
                    const a = Number(u) <= Number(v) ? u : v;
                    const b = Number(u) <= Number(v) ? v : u;
                    const key = `${a}-${b}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        pairs.push({ a, b, label: `${a}–${b}` });
                    }
                }
            });
            return pairs;
        };

        const buildColors = (inTreeSet) => {
            const cor = {};
            nodeIds.forEach((v) => {
                if (inTreeSet && inTreeSet.has(v)) {
                    cor[v] = 'Cinza';
                } else if (match[v] !== null) {
                    cor[v] = 'Preto';
                } else {
                    cor[v] = 'Branco';
                }
            });
            return cor;
        };

        const buildEdgeStates = (optsSnap) => {
            const s = optsSnap || {};
            const states = {};

            // 1. Arestas atualmente no emparelhamento M (verde esmeralda)
            const pairs = getMatchingPairs();
            pairs.forEach(({ a, b }) => {
                const eId = findEdgeId(a, b);
                if (eId) states[eId] = 'tree';
            });

            // 2. Arestas da árvore alternante de busca (âmbar tracejado se não em M)
            if (s.treeEdges) {
                s.treeEdges.forEach((eId) => {
                    if (!states[eId]) states[eId] = 'cycle';
                });
            }

            // 3. Arestas da Flor (Blossom) contraída (roxo)
            if (s.blossomEdges) {
                s.blossomEdges.forEach((eId) => {
                    states[eId] = 'cross';
                });
            }

            // 4. Caminho aumentante encontrado (azul)
            if (s.pathEdges) {
                s.pathEdges.forEach((eId) => {
                    states[eId] = 'path';
                });
            }

            return states;
        };

        const pushSnapshot = (description, optsSnap) => {
            const s = optsSnap || {};
            const pairs = getMatchingPairs();
            const baseMap = {};
            nodeIds.forEach((v) => {
                baseMap[v] = s.base ? s.base[v] : null;
            });

            snapshots.push({
                algorithm: 'BLOSSOM',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: buildColors(s.inTreeSet),
                pi: cloneObj(match), // Parceiro match[v]
                d: baseMap,          // Base atual da flor base[v] (durante busca)
                f: null,
                queueOrStack: pairs.map((pr) => pr.label),
                activeNode: s.activeNode !== undefined ? s.activeNode : null,
                changedNodes: s.changedNodes ? s.changedNodes.slice() : [],
                edgeStates: buildEdgeStates(s),
                activeEdge: s.activeEdge || null,
                pathNodes: s.pathNodes ? s.pathNodes.slice() : [],
                blossomNodes: s.blossomNodes ? s.blossomNodes.slice() : [],
                matchingSize: pairs.length,
                description: description
            });
        };

        pushSnapshot(
            `Estado inicial: emparelhamento vazio ($|M| = 0$). Todos os $|V| = ${nodeIds.length}$ vértices estão livres (expostos).`,
            {}
        );

        let totalBlossoms = 0;

        for (let rIdx = 0; rIdx < nodeIds.length; rIdx++) {
            const root = nodeIds[rIdx];
            if (match[root] !== null) continue;

            const p = {};
            const base = {};
            const used = {};
            const inTree = new Set([root]);
            const treeEdges = new Set();

            nodeIds.forEach((v) => {
                p[v] = null;
                base[v] = v;
                used[v] = false;
            });

            const q = [root];
            used[root] = true;

            const lca = (aStart, bStart) => {
                const visited = new Set();
                let a = aStart;
                while (true) {
                    a = base[a];
                    visited.add(a);
                    if (match[a] === null) break;
                    a = p[match[a]];
                }
                let b = bStart;
                while (true) {
                    b = base[b];
                    if (visited.has(b)) return b;
                    b = p[match[b]];
                }
            };

            const markPath = (vStart, b, childrenStart, blossomBases) => {
                let v = vStart;
                let children = childrenStart;
                while (base[v] !== b) {
                    blossomBases.add(base[v]);
                    blossomBases.add(base[match[v]]);
                    p[v] = children;
                    children = match[v];
                    v = p[match[v]];
                }
            };

            let foundTarget = null;

            while (q.length > 0 && foundTarget === null) {
                const v = q.shift();
                const neighbors = adj[v] || [];

                for (let j = 0; j < neighbors.length; j++) {
                    const to = neighbors[j];
                    if (to === v || base[v] === base[to] || match[v] === to) {
                        continue;
                    }

                    // Caso A: Aresta entre dois vértices externos -> Ciclo ímpar (Flor / Blossom)!
                    if (to === root || (match[to] !== null && p[match[to]] !== null)) {
                        const curbase = lca(v, to);
                        const blossomBases = new Set();
                        markPath(v, curbase, to, blossomBases);
                        markPath(to, curbase, v, blossomBases);
                        totalBlossoms += 1;

                        const blossomVertices = [];
                        nodeIds.forEach((i) => {
                            if (blossomBases.has(base[i]) || base[i] === curbase) {
                                blossomVertices.push(i);
                            }
                            if (blossomBases.has(base[i])) {
                                base[i] = curbase;
                                if (!used[i]) {
                                    used[i] = true;
                                    q.push(i);
                                }
                            }
                        });

                        const bSet = new Set(blossomVertices);
                        const blossomEdges = new Set();
                        blossomVertices.forEach((u) => {
                            (adj[u] || []).forEach((w) => {
                                if (w !== u && bSet.has(w)) {
                                    const eId = findEdgeId(u, w);
                                    if (eId) blossomEdges.add(eId);
                                }
                            });
                        });

                        blossomVertices.forEach((u) => inTree.add(u));
                        const bridgeEdgeId = findEdgeId(v, to);

                        pushSnapshot(
                            `Flor (Blossom) detectada pela aresta $(${v}, ${to})$! Ciclo ímpar $\\{${blossomVertices.join(', ')}\\}$ contraído na base \`${curbase}\`.`,
                            {
                                base: base,
                                inTreeSet: inTree,
                                treeEdges: treeEdges,
                                blossomNodes: blossomVertices,
                                blossomEdges: blossomEdges,
                                activeNode: curbase,
                                changedNodes: blossomVertices,
                                activeEdge: bridgeEdgeId
                            }
                        );
                    } else if (p[to] === null) {
                        // Caso B: Vértice ainda não alcançado na árvore alternante
                        p[to] = v;
                        inTree.add(to);
                        const eTo = findEdgeId(v, to);
                        if (eTo) treeEdges.add(eTo);

                        if (match[to] === null) {
                            foundTarget = to;
                            break;
                        }

                        const partner = match[to];
                        inTree.add(partner);
                        used[partner] = true;
                        q.push(partner);
                    }
                }
            }

            if (foundTarget !== null) {
                // Reconstrói caminho aumentante antes de inverter o emparelhamento
                const augNodes = [];
                const augEdges = new Set();
                let cur = foundTarget;
                const guard = new Set();
                while (cur !== null && !guard.has(cur)) {
                    guard.add(cur);
                    augNodes.unshift(cur);
                    const pv = p[cur];
                    if (pv !== null) {
                        const e1 = findEdgeId(pv, cur);
                        if (e1) augEdges.add(e1);
                        augNodes.unshift(pv);
                        const next = match[pv];
                        if (next !== null) {
                            const e2 = findEdgeId(next, pv);
                            if (e2) augEdges.add(e2);
                        }
                        cur = next;
                    } else {
                        cur = null;
                    }
                }

                const pathSeq = augNodes.join(' - ');
                pushSnapshot(
                    `Caminho aumentante encontrado a partir de \`${root}\`: $${pathSeq}$ (comprimento ${augNodes.length - 1}). Invertendo arestas do caminho.`,
                    {
                        base: base,
                        inTreeSet: inTree,
                        pathNodes: augNodes,
                        pathEdges: augEdges,
                        activeNode: foundTarget,
                        changedNodes: augNodes
                    }
                );

                // Aplica o aumento (flip) ao longo do caminho aumentante
                let flipCur = foundTarget;
                while (flipCur !== null) {
                    const pv = p[flipCur];
                    const next = pv !== null ? match[pv] : null;
                    match[flipCur] = pv;
                    match[pv] = flipCur;
                    flipCur = next;
                }

                const newPairs = getMatchingPairs();
                pushSnapshot(
                    `Emparelhamento aumentado para $|M| = ${newPairs.length}$ após atualizar o caminho entre \`${root}\` e \`${foundTarget}\`.`,
                    {
                        changedNodes: augNodes,
                        activeNode: foundTarget
                    }
                );
            }
        }

        const finalPairs = getMatchingPairs();
        const isPerfect = finalPairs.length * 2 === nodeIds.length && nodeIds.length > 0;
        const blossomSummary = totalBlossoms > 0
            ? ` (${totalBlossoms} ${totalBlossoms === 1 ? 'contração de flor' : 'contrações de flores'}).`
            : '.';

        if (isPerfect) {
            pushSnapshot(
                `Edmonds Blossom concluído! Emparelhamento perfeito encontrado com $|M| = ${finalPairs.length}$ pares cobrindo todos os $|V| = ${nodeIds.length}$ vértices${blossomSummary}`,
                {}
            );
        } else {
            const exposed = nodeIds.filter((v) => match[v] === null);
            pushSnapshot(
                `Edmonds Blossom concluído! Emparelhamento máximo $|M| = ${finalPairs.length}$${blossomSummary} Vértices livres: ${exposed.length > 0 ? exposed.join(', ') : 'nenhum'}.`,
                {}
            );
        }

        return snapshots;
    }

    global.SGD.Algoritmos.edmondsBlossom = executarEdmondsBlossom;
})(window);
