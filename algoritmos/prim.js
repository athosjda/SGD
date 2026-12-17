/* ==========================================================================
   SGD — Árvore Geradora Mínima / Prim (algoritmos/prim.js)
   Implementação CLRS (MST-PRIM) com fila de prioridade Q, atualizações de
   key[v] / π[v], distinção entre arestas confirmadas na AGM e candidatas
   de corte, e cálculo do peso total W(T).
   Complexidade: O(|E| log |V|). Requer grafo não direcionado.
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarPrim(adj, nodeIds, startId, findEdgeId, options) {
        const { cloneObj, roundWeight } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isWeighted = Boolean(opts.isWeighted);

        const getW = (edgeId) => {
            if (!isWeighted || !edgeId || typeof opts.getEdgeWeight !== 'function') return 1;
            const w = Number(opts.getEdgeWeight(edgeId));
            return Number.isFinite(w) ? roundWeight(w) : 1;
        };

        const snapshots = [];
        const cor = {};     // Branco = aberto (∞), Cinza = na fila Q, Preto = na AGM (T)
        const pi = {};
        const key = {};
        const inMST = new Set();
        const mstEdgeIds = new Set();
        let totalWeight = 0;

        nodeIds.forEach((id) => {
            cor[id] = 'Branco';
            pi[id] = null;
            key[id] = null;
        });

        const getQueueSnapshot = () => {
            return nodeIds
                .filter((id) => !inMST.has(id) && key[id] !== null)
                .sort((a, b) => (key[a] - key[b]) || (Number(a) - Number(b)))
                .map((id) => ({ id: id, dist: key[id] }));
        };

        const buildEdgeStates = (rejectedEdgeId) => {
            const states = {};
            // 1. Arestas candidatas no corte atual (v ainda em Q com π[v] definido)
            nodeIds.forEach((v) => {
                if (!inMST.has(v) && pi[v] !== null) {
                    const eId = findEdgeId(pi[v], v);
                    if (eId) states[eId] = 'cross';
                }
            });
            // 2. Arestas já confirmadas na AGM (T)
            mstEdgeIds.forEach((eId) => {
                states[eId] = 'tree';
            });
            // 3. Aresta testada e descartada neste passo
            if (rejectedEdgeId && !states[rejectedEdgeId]) {
                states[rejectedEdgeId] = 'cycle';
            }
            return states;
        };

        const pushSnapshot = (description, activeNode, changedNodes, activeEdge, rejectedEdgeId) => {
            snapshots.push({
                algorithm: 'PRIM',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: cloneObj(pi),
                d: cloneObj(key),
                f: null,
                queueOrStack: getQueueSnapshot(),
                activeNode: activeNode !== undefined ? activeNode : null,
                changedNodes: changedNodes ? changedNodes.slice() : [],
                edgeStates: buildEdgeStates(rejectedEdgeId),
                activeEdge: activeEdge || null,
                totalWeight: roundWeight(totalWeight),
                description: description
            });
        };

        pushSnapshot(
            'Estado inicial: todos os vértices começam abertos com $\\text{key}[v] = \\infty$ e $\\pi[v] = \\varnothing$.',
            null,
            [],
            null,
            null
        );

        key[startId] = 0;
        cor[startId] = 'Cinza';

        pushSnapshot(
            `Inicializando raiz \`${startId}\` com $\\text{key}[${startId}] = 0$ na fila de prioridade $Q$.`,
            startId,
            [startId],
            null,
            null
        );

        while (true) {
            // EXTRACT-MIN(Q): escolhe vértice fora de T com menor key[u]
            let u = null;
            let bestKey = Infinity;
            nodeIds.forEach((id) => {
                if (!inMST.has(id) && key[id] !== null && key[id] < bestKey) {
                    bestKey = key[id];
                    u = id;
                }
            });

            if (u === null) break;

            inMST.add(u);
            cor[u] = 'Preto';

            let addedEdgeId = null;
            if (pi[u] !== null) {
                addedEdgeId = findEdgeId(pi[u], u);
                if (addedEdgeId) {
                    mstEdgeIds.add(addedEdgeId);
                }
                totalWeight = roundWeight(totalWeight + key[u]);

                pushSnapshot(
                    `Extraindo mínimo \`${u}\` de $Q$: aresta $(${pi[u]}, ${u})$ ($w = ${key[u]}$) adicionada à AGM. Custo acumulado $W(T) = ${totalWeight}$.`,
                    u,
                    [u],
                    addedEdgeId,
                    null
                );
            } else {
                pushSnapshot(
                    `Extraindo raiz \`${u}\` de $Q$ ($\\text{key}[${u}] = 0$) para iniciar a árvore $T$.`,
                    u,
                    [u],
                    null,
                    null
                );
            }

            const neighbors = adj[u] || [];
            neighbors.forEach((v) => {
                if (inMST.has(v)) return; // Ignora vértices já em T e laços (u, u)

                const edgeId = findEdgeId(u, v);
                if (!edgeId) return;

                const w = getW(edgeId);
                if (key[v] === null || w < key[v]) {
                    const oldText = key[v] === null ? '\\infty' : String(key[v]);
                    key[v] = w;
                    pi[v] = u;
                    cor[v] = 'Cinza';

                    pushSnapshot(
                        `Atualizando corte em $(${u}, ${v})$ ($w = ${w}$): $w = ${w} < ${oldText}$ → atualiza $\\text{key}[${v}] = ${w}$ e $\\pi[${v}] = ${u}$.`,
                        v,
                        [v],
                        edgeId,
                        null
                    );
                } else {
                    pushSnapshot(
                        `Verificando aresta $(${u}, ${v})$ ($w = ${w}$): $w = ${w} \\ge \\text{key}[${v}] = ${key[v]}$ — mantém candidata atual.`,
                        u,
                        [],
                        edgeId,
                        edgeId
                    );
                }
            });
        }

        const unvisited = nodeIds.filter((id) => !inMST.has(id));
        if (unvisited.length > 0) {
            pushSnapshot(
                `Prim concluído na componente de \`${startId}\`! ${mstEdgeIds.size} aresta(s) na AGM com peso total $W(T) = ${totalWeight}$. Grafo desconexo (não alcançados: ${unvisited.join(', ')}).`,
                null,
                [],
                null,
                null
            );
        } else {
            pushSnapshot(
                `Prim concluído! Árvore Geradora Mínima com ${mstEdgeIds.size} aresta(s) e peso total $W(T) = ${totalWeight}$.`,
                null,
                [],
                null,
                null
            );
        }

        return snapshots;
    }

    global.SGD.Algoritmos.prim = executarPrim;
})(window);
