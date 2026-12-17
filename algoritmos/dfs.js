/* ==========================================================================
   SGD — Busca em Profundidade / DFS (algoritmos/dfs.js)
   Gera snapshots determinísticos com tempos de descoberta D e finalização F,
   além de classificação de arestas/arcos (árvore, retorno, avanço/cruzamento).
   Complexidade: O(|V| + |E|).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarDFS(adj, nodeIds, startId, findEdgeId, options) {
        const { cloneObj, formatEdgeRef, formatWeightSuffix } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isDirected = Boolean(opts.isDirected);
        const edgeWord = isDirected ? 'arco' : 'aresta';

        const snapshots = [];
        const cor = {};
        const pi = {};
        const d = {};
        const f = {};
        const edgeStates = {};
        const callStack = [];
        let tempo = 0;

        nodeIds.forEach((id) => {
            cor[id] = 'Branco';
            pi[id] = null;
            d[id] = null;
            f[id] = null;
        });

        const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
            snapshots.push({
                algorithm: 'DFS',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: cloneObj(pi),
                d: cloneObj(d),
                f: cloneObj(f),
                queueOrStack: callStack.slice(),
                activeNode: activeNode !== undefined ? activeNode : null,
                changedNodes: changedNodes ? changedNodes.slice() : [],
                edgeStates: cloneObj(edgeStates),
                activeEdge: activeEdge || null,
                description: description
            });
        };

        pushSnapshot(
            'Estado inicial: todos os nós começam Brancos com tempos $d[v]$ e $f[v]$ indefinidos.',
            null,
            [],
            null
        );

        function visitar(v, parent, incomingEdgeId) {
            tempo += 1;
            d[v] = tempo;
            cor[v] = 'Cinza';
            callStack.push(v);

            if (parent === null) {
                pushSnapshot(
                    `Iniciando DFS no nó \`${v}\` (Cinza) no instante $d[${v}] = ${tempo}$.`,
                    v,
                    [v],
                    null
                );
            } else {
                const wSuffix = formatWeightSuffix(incomingEdgeId, opts);
                pushSnapshot(
                    `Descendo de \`${parent}\` para \`${v}\`${wSuffix} (Cinza): $\\pi[${v}] = ${parent}$ e $d[${v}] = ${tempo}$.`,
                    v,
                    [v],
                    incomingEdgeId
                );
            }

            const neighbors = adj[v] || [];
            neighbors.forEach((w) => {
                const edgeId = findEdgeId(v, w);
                const wSuffix = formatWeightSuffix(edgeId, opts);
                const eRef = formatEdgeRef(v, w, isDirected);

                if (cor[w] === 'Branco') {
                    if (edgeId) {
                        edgeStates[edgeId] = 'tree';
                    }
                    pi[w] = v;
                    visitar(w, v, edgeId);
                } else if (edgeId && !edgeStates[edgeId]) {
                    if (cor[w] === 'Cinza' && (isDirected || w !== parent)) {
                        edgeStates[edgeId] = 'cycle';
                        const loopMsg = w === v
                            ? `Nó \`${v}\` possui laço ${eRef}${wSuffix} — ${edgeWord} de retorno (ciclo de comprimento 1).`
                            : `Nó \`${v}\` encontrou ancestral \`${w}\` ativo (Cinza) — ${edgeWord} ${eRef}${wSuffix} é de retorno (ciclo).`;
                        pushSnapshot(
                            loopMsg,
                            v,
                            [],
                            edgeId
                        );
                    } else if (isDirected && cor[w] === 'Preto') {
                        edgeStates[edgeId] = 'cross';
                        const kind = d[v] < d[w] ? 'avanço' : 'cruzamento';
                        pushSnapshot(
                            `Nó \`${v}\` visitou \`${w}\` já finalizado (Preto) — arco ${eRef}${wSuffix} é de ${kind}.`,
                            v,
                            [],
                            edgeId
                        );
                    }
                }
            });

            cor[v] = 'Preto';
            tempo += 1;
            f[v] = tempo;
            callStack.pop();

            pushSnapshot(
                `Nó \`${v}\` finalizado (Preto) em $f[${v}] = ${tempo}$. Retornando na pilha de chamadas.`,
                v,
                [v],
                null
            );
        }

        visitar(startId, null, null);

        // Visita componentes desconexos / não alcançáveis restantes
        nodeIds.forEach((id) => {
            if (cor[id] === 'Branco') {
                visitar(id, null, null);
            }
        });

        pushSnapshot(
            `DFS concluído! Todos os $|V| = ${nodeIds.length}$ nós foram explorados ($t_{\\text{total}} = ${tempo}$).`,
            null,
            [],
            null
        );

        return snapshots;
    }

    global.SGD.Algoritmos.dfs = executarDFS;
})(window);
