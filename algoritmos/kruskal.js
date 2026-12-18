/* ==========================================================================
   SGD — Árvore Geradora Mínima / Kruskal (algoritmos/kruskal.js)
   Implementação CLRS (MST-KRUSKAL) com estrutura de conjuntos disjuntos
   (Union-Find com união por rank e compressão de caminho).
   Aceita pesos reais w(u, v) ∈ ℝ e grafos desconexos (Floresta Geradora Mínima).
   Complexidade: O(|E| log |E|). Requer grafo não direcionado.
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};

    function executarKruskal(edgesList, nodeIds, options) {
        const { cloneObj, roundWeight } = global.SGD.AlgoUtils;
        const opts = options || {};
        const isWeighted = Boolean(opts.isWeighted);

        // Prepara e ordena arestas em ordem crescente de peso
        const sortedEdges = (edgesList || []).map((e) => {
            const w = isWeighted && Number.isFinite(Number(e.weight)) ? roundWeight(Number(e.weight)) : 1;
            const a = Number(e.source) <= Number(e.target) ? String(e.source) : String(e.target);
            const b = Number(e.source) <= Number(e.target) ? String(e.target) : String(e.source);
            return {
                id: e.id,
                u: a,
                v: b,
                w: w
            };
        }).sort((e1, e2) => {
            if (e1.w !== e2.w) return e1.w - e2.w;
            if (Number(e1.u) !== Number(e2.u)) return Number(e1.u) - Number(e2.u);
            return Number(e1.v) - Number(e2.v);
        });

        // Estrutura Union-Find (DSU)
        const parent = {};
        const rank = {};
        const compSize = {};
        const cor = {}; // Branco = isolado (|C|=1), Preto = conectado na AGM

        nodeIds.forEach((id) => {
            parent[id] = id;
            rank[id] = 0;
            compSize[id] = 1;
            cor[id] = 'Branco';
        });

        const findSet = (x) => {
            if (parent[x] !== x) {
                parent[x] = findSet(parent[x]);
            }
            return parent[x];
        };

        const unionSets = (ru, rv) => {
            if (ru === rv) return ru;
            let root = ru;
            let child = rv;
            if (rank[ru] < rank[rv] || (rank[ru] === rank[rv] && Number(rv) < Number(ru))) {
                root = rv;
                child = ru;
            }
            parent[child] = root;
            compSize[root] += compSize[child];
            if (rank[ru] === rank[rv]) {
                rank[root] += 1;
            }
            return root;
        };

        const getRepresentativesSnapshot = () => {
            const rep = {};
            const sizes = {};
            nodeIds.forEach((id) => {
                const r = findSet(id);
                rep[id] = r;
                sizes[id] = compSize[r];
            });
            return { rep, sizes };
        };

        const edgeStates = {};
        const mstEdgeIds = new Set();
        let totalWeight = 0;
        const snapshots = [];

        const buildRemainingEdgeChips = (startIdx) => {
            return sortedEdges.slice(startIdx).map((e) => ({
                id: `${e.u}–${e.v}`,
                dist: e.w
            }));
        };

        const pushSnapshot = (description, nextEdgeIdx, activeNode, changedNodes, activeEdge) => {
            const { rep, sizes } = getRepresentativesSnapshot();
            snapshots.push({
                algorithm: 'KRUSKAL',
                stepIndex: snapshots.length,
                nodeIds: nodeIds.slice(),
                cor: cloneObj(cor),
                pi: rep,     // Representante FIND-SET(v)
                d: sizes,    // Tamanho da componente |C(v)|
                f: null,
                queueOrStack: buildRemainingEdgeChips(nextEdgeIdx),
                activeNode: activeNode !== undefined ? activeNode : null,
                changedNodes: changedNodes ? changedNodes.slice() : [],
                edgeStates: cloneObj(edgeStates),
                activeEdge: activeEdge || null,
                totalWeight: roundWeight(totalWeight),
                description: description
            });
        };

        pushSnapshot(
            `Estado inicial (MAKE-SET): cada um dos $|V| = ${nodeIds.length}$ vértices forma sua própria componente. ${sortedEdges.length} aresta(s) ordenadas por peso crescente.`,
            0,
            null,
            [],
            null
        );

        const targetEdgeCount = Math.max(0, nodeIds.length - 1);

        for (let i = 0; i < sortedEdges.length; i++) {
            const e = sortedEdges[i];
            const ru = findSet(e.u);
            const rv = findSet(e.v);

            if (ru !== rv) {
                const newRoot = unionSets(ru, rv);
                mstEdgeIds.add(e.id);
                edgeStates[e.id] = 'tree';
                cor[e.u] = 'Preto';
                cor[e.v] = 'Preto';
                totalWeight = roundWeight(totalWeight + e.w);

                // Marca vértices pertencentes à componente recém-unida para destaque na tabela
                const mergedNodes = nodeIds.filter((id) => findSet(id) === newRoot);

                pushSnapshot(
                    `Aresta $(${e.u}, ${e.v})$ ($w = ${e.w}$) aceita! $\\text{FIND}(${e.u}) = ${ru} \\ne \\text{FIND}(${e.v}) = ${rv}$ → $\\text{UNION}$ (rep. \`${newRoot}\`). Custo $W(T) = ${totalWeight}$.`,
                    i + 1,
                    e.v,
                    mergedNodes,
                    e.id
                );

                if (mstEdgeIds.size === targetEdgeCount) {
                    break;
                }
            } else {
                edgeStates[e.id] = 'cycle';
                const loopNote = e.u === e.v
                    ? `laço $(${e.u}, ${e.u})$`
                    : `aresta $(${e.u}, ${e.v})$`;

                pushSnapshot(
                    `Aresta descartada: ${loopNote} ($w = ${e.w}$) tem $\\text{FIND}(${e.u}) = \\text{FIND}(${e.v}) = ${ru}$ — formaria um ciclo.`,
                    i + 1,
                    e.u,
                    [],
                    e.id
                );
            }
        }

        // Conta componentes conexas finais
        const distinctRoots = new Set(nodeIds.map((id) => findSet(id)));
        if (distinctRoots.size <= 1) {
            pushSnapshot(
                `Kruskal concluído! Árvore Geradora Mínima completa com ${mstEdgeIds.size} aresta(s) e peso total $W(T) = ${totalWeight}$.`,
                sortedEdges.length,
                null,
                [],
                null
            );
        } else {
            pushSnapshot(
                `Kruskal concluído! Grafo desconexo (${distinctRoots.size} componentes) — Floresta Geradora Mínima com ${mstEdgeIds.size} aresta(s) e peso total $W(F) = ${totalWeight}$.`,
                sortedEdges.length,
                null,
                [],
                null
            );
        }

        return snapshots;
    }

    global.SGD.Algoritmos.kruskal = executarKruskal;
})(window);
