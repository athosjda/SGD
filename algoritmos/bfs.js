/* ==========================================================================
   SGD — Busca em Largura / BFS (algoritmos/bfs.js)
   Gera snapshots determinísticos para navegação livre entre Ant e Prox.
   Complexidade: O(|V| + |E|).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarBFS(adj, nodeIds, startId, findEdgeId, options) {
        const { cloneObj, formatEdgeRef, formatWeightSuffix } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isDirected = Boolean(opts.isDirected);
        const edgeWord = isDirected ? 'arco' : 'aresta';

        const snapshots = [];
        const cor = {};
        const pi = {};
        const d = {};
        const edgeStates = {};
        const queue = [];

        nodeIds.forEach((id) => {
            cor[id] = 'Branco';
            pi[id] = null;
            d[id] = null;
        });

        const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
            snapshots.push({
                algorithm: 'BFS',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: cloneObj(pi),
                d: cloneObj(d),
                f: null,
                queueOrStack: queue.slice(),
                activeNode: activeNode !== undefined ? activeNode : null,
                changedNodes: changedNodes ? changedNodes.slice() : [],
                edgeStates: cloneObj(edgeStates),
                activeEdge: activeEdge || null,
                description: description
            });
        };

        pushSnapshot(
            'Estado inicial: todos os nós começam Brancos (não visitados) com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$.',
            null,
            [],
            null
        );

        cor[startId] = 'Cinza';
        d[startId] = 0;
        queue.push(startId);

        pushSnapshot(
            `Nó inicial \`${startId}\` descoberto (Cinza) com $d[${startId}] = 0$ e inserido na fila.`,
            startId,
            [startId],
            null
        );

        while (queue.length > 0) {
            const v = queue[0];
            const neighbors = adj[v] || [];

            neighbors.forEach((w) => {
                const edgeId = findEdgeId(v, w);
                const wSuffix = formatWeightSuffix(edgeId, opts);
                const eRef = formatEdgeRef(v, w, isDirected);

                if (cor[w] === 'Branco') {
                    if (edgeId) {
                        edgeStates[edgeId] = 'tree';
                    }
                    cor[w] = 'Cinza';
                    pi[w] = v;
                    d[w] = d[v] + 1;
                    queue.push(w);

                    pushSnapshot(
                        `Explorando \`${v}\`: vizinho \`${w}\` descoberto via ${edgeWord} ${eRef}${wSuffix} com $\\pi[${w}] = ${v}$ e $d[${w}] = ${d[w]}$.`,
                        w,
                        [w],
                        edgeId
                    );
                } else if (edgeId && !edgeStates[edgeId]) {
                    if (w === v) {
                        edgeStates[edgeId] = 'cycle';
                        pushSnapshot(
                            `Explorando \`${v}\`: laço ${eRef}${wSuffix} detectado (ciclo de comprimento 1).`,
                            v,
                            [],
                            edgeId
                        );
                    } else if (cor[w] === 'Cinza' && (isDirected || pi[v] !== w)) {
                        edgeStates[edgeId] = 'cycle';
                        pushSnapshot(
                            `Explorando \`${v}\`: vizinho \`${w}\` já está na fila (Cinza) — ${edgeWord} ${eRef}${wSuffix} forma ciclo/cruzamento.`,
                            v,
                            [],
                            edgeId
                        );
                    } else if (isDirected && cor[w] === 'Preto') {
                        edgeStates[edgeId] = 'cross';
                        pushSnapshot(
                            `Explorando \`${v}\`: arco ${eRef}${wSuffix} aponta para \`${w}\` já finalizado (Preto).`,
                            v,
                            [],
                            edgeId
                        );
                    }
                }
            });

            cor[v] = 'Preto';
            queue.shift();

            pushSnapshot(
                `Todos os ${isDirected ? 'arcos de saída' : 'vizinhos'} de \`${v}\` foram verificados. Nó \`${v}\` finalizado (Preto) e removido da fila.`,
                v,
                [v],
                null
            );
        }

        const unvisited = nodeIds.filter((id) => cor[id] === 'Branco');
        if (unvisited.length > 0) {
            pushSnapshot(
                `BFS concluído! Nós não alcançáveis a partir de \`${startId}\`: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
                null,
                [],
                null
            );
        } else {
            pushSnapshot(
                `BFS concluído a partir de \`${startId}\`! Todos os $|V| = ${nodeIds.length}$ nós foram visitados.`,
                null,
                [],
                null
            );
        }

        return snapshots;
    }

    global.SGD.Algoritmos.bfs = executarBFS;
})(window);
