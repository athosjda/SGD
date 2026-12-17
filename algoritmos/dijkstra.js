/* ==========================================================================
   SGD — Caminho Mínimo / Dijkstra (algoritmos/dijkstra.js)
   Implementação CLRS com fila de prioridade Q, relaxamento e destaque de
   caminho mínimo até destino opcional. Requer pesos w(u, v) >= 0.
   Complexidade: O((|V| + |E|) log |V|).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarDijkstra(adj, nodeIds, startId, findEdgeId, options) {
        const { cloneObj, roundWeight, formatEdgeRef } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isDirected = Boolean(opts.isDirected);
        const isWeighted = Boolean(opts.isWeighted);
        const targetId = opts.targetId && nodeIds.includes(opts.targetId) ? opts.targetId : null;
        const edgeWord = isDirected ? 'arco' : 'aresta';

        const getW = (edgeId) => {
            if (!isWeighted || !edgeId || typeof opts.getEdgeWeight !== 'function') return 1;
            const w = Number(opts.getEdgeWeight(edgeId));
            return Number.isFinite(w) ? roundWeight(w) : 1;
        };

        const snapshots = [];
        const cor = {};     // Branco = aberto (∞), Cinza = na fila Q (d < ∞), Preto = fechado (S)
        const pi = {};
        const d = {};
        const settled = new Set();

        nodeIds.forEach((id) => {
            cor[id] = 'Branco';
            pi[id] = null;
            d[id] = null;
        });

        const getQueueSnapshot = () => {
            return nodeIds
                .filter((id) => !settled.has(id) && d[id] !== null)
                .sort((a, b) => (d[a] - d[b]) || (Number(a) - Number(b)))
                .map((id) => ({ id: id, dist: d[id] }));
        };

        const buildEdgeStates = (rejectedEdgeId, pathEdgeSet) => {
            const states = {};
            nodeIds.forEach((v) => {
                if (pi[v] !== null) {
                    const eId = findEdgeId(pi[v], v);
                    if (eId) {
                        states[eId] = 'tree';
                    }
                }
            });
            if (rejectedEdgeId && !states[rejectedEdgeId]) {
                states[rejectedEdgeId] = 'cycle';
            }
            if (pathEdgeSet) {
                pathEdgeSet.forEach((eId) => {
                    states[eId] = 'path';
                });
            }
            return states;
        };

        const pushSnapshot = (description, activeNode, changedNodes, activeEdge, rejectedEdgeId, pathNodes, pathEdgeSet) => {
            snapshots.push({
                algorithm: 'DIJKSTRA',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: cloneObj(pi),
                d: cloneObj(d),
                f: null,
                queueOrStack: getQueueSnapshot(),
                activeNode: activeNode !== undefined ? activeNode : null,
                changedNodes: changedNodes ? changedNodes.slice() : [],
                edgeStates: buildEdgeStates(rejectedEdgeId, pathEdgeSet),
                activeEdge: activeEdge || null,
                pathNodes: pathNodes ? pathNodes.slice() : [],
                description: description
            });
        };

        pushSnapshot(
            'Estado inicial: todos os nós começam abertos com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$.',
            null,
            [],
            null,
            null
        );

        d[startId] = 0;
        cor[startId] = 'Cinza';

        pushSnapshot(
            `Inicializando origem \`${startId}\` com $d[${startId}] = 0$ na fila de prioridade $Q$.`,
            startId,
            [startId],
            null,
            null
        );

        let targetReached = false;

        while (true) {
            // EXTRACT-MIN(Q): seleciona nó não fechado com menor d[u]
            let u = null;
            let bestDist = Infinity;
            nodeIds.forEach((id) => {
                if (!settled.has(id) && d[id] !== null && d[id] < bestDist) {
                    bestDist = d[id];
                    u = id;
                }
            });

            if (u === null) break;

            settled.add(u);
            cor[u] = 'Preto';

            pushSnapshot(
                `Extraindo mínimo \`${u}\` de $Q$ ($d[${u}] = ${d[u]}$). Distância ótima de \`${u}\` finalizada ($${u} \\in S$).`,
                u,
                [u],
                null,
                null
            );

            if (targetId && u === targetId) {
                targetReached = true;
                break;
            }

            const neighbors = adj[u] || [];
            neighbors.forEach((v) => {
                if (settled.has(v)) return;

                const edgeId = findEdgeId(u, v);
                if (!edgeId) return;

                const w = getW(edgeId);
                const candidate = roundWeight(d[u] + w);
                const eRef = formatEdgeRef(u, v, isDirected);

                if (d[v] === null || candidate < d[v]) {
                    const oldDistText = d[v] === null ? '\\infty' : String(d[v]);
                    d[v] = candidate;
                    pi[v] = u;
                    cor[v] = 'Cinza';

                    pushSnapshot(
                        `Relaxamento em ${edgeWord} ${eRef} ($w = ${w}$): $d[${u}] + w = ${d[u]} + ${w} = ${candidate} < ${oldDistText}$ → atualiza $d[${v}] = ${candidate}$ e $\\pi[${v}] = ${u}$.`,
                        v,
                        [v],
                        edgeId,
                        null
                    );
                } else {
                    pushSnapshot(
                        `Verificando ${edgeWord} ${eRef} ($w = ${w}$): $d[${u}] + w = ${candidate} \\ge d[${v}] = ${d[v]}$ — sem melhoria.`,
                        u,
                        [],
                        edgeId,
                        edgeId
                    );
                }
            });
        }

        if (targetId) {
            if (targetReached || d[targetId] !== null) {
                const pathNodes = [];
                const pathEdges = new Set();
                let curr = targetId;
                const guard = new Set();
                while (curr !== null && !guard.has(curr)) {
                    guard.add(curr);
                    pathNodes.unshift(curr);
                    const prev = pi[curr];
                    if (prev !== null) {
                        const eId = findEdgeId(prev, curr);
                        if (eId) pathEdges.add(eId);
                    }
                    curr = prev;
                }
                const arrowSeq = pathNodes.join(' \\to ');
                pushSnapshot(
                    `Dijkstra concluído! Caminho mínimo $${arrowSeq}$ com custo total $d[${targetId}] = ${d[targetId]}$.`,
                    targetId,
                    pathNodes,
                    null,
                    null,
                    pathNodes,
                    pathEdges
                );
            } else {
                pushSnapshot(
                    `Dijkstra concluído: o destino \`${targetId}\` não é alcançável a partir de \`${startId}\` ($d[${targetId}] = \\infty$).`,
                    null,
                    [],
                    null,
                    null
                );
            }
        } else {
            const unvisited = nodeIds.filter((id) => d[id] === null);
            if (unvisited.length > 0) {
                pushSnapshot(
                    `Dijkstra concluído a partir de \`${startId}\`! Nós inalcançáveis: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
                    null,
                    [],
                    null,
                    null
                );
            } else {
                pushSnapshot(
                    `Dijkstra concluído! Árvore de caminhos mínimos a partir de \`${startId}\` calculada para todos os $|V| = ${nodeIds.length}$ nós.`,
                    null,
                    [],
                    null,
                    null
                );
            }
        }

        return snapshots;
    }

    global.SGD.Algoritmos.dijkstra = executarDijkstra;
})(window);
