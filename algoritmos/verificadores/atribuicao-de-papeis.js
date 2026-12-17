/* ==========================================================================
   SGD — Verificador Polinomial: Atribuição de Papéis (Role Assignment)
   algoritmos/verificadores/atribuicao-de-papeis.js

   O problema de decisão de atribuição de papéis é NP-Completo; este módulo
   implementa o verificador polinomial dada uma coloração candidata p: V_G -> V_R:
     p(N_G(v)) = N_R(p(v))  para todo v ∈ V_G
   (e opcionalmente sobrejetividade p(V_G) = V_R).
   Complexidade: O(|V_G| + |E_G| + |V_R| + |E_R|).
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Verificadores = global.SGD.Verificadores || {};

    function verificarAtribuicaoPapeis(graphData, roleData, options) {
        const opts = options || {};
        const requireSurjective = opts.requireSurjective !== false;

        const nodeIds = graphData.nodeIds || [];
        const colors = graphData.colors || {};
        const adjG = graphData.adj || {};
        const edgesG = graphData.edges || [];

        const roleIds = roleData.roleIds || [];
        const adjR = roleData.adj || {};

        const roleSet = new Set(roleIds);
        const roleOrder = new Map(roleIds.map((r, i) => [r, i]));
        const sortRoles = (arr) => arr.slice().sort((a, b) => {
            const ia = roleOrder.has(a) ? roleOrder.get(a) : 99;
            const ib = roleOrder.has(b) ? roleOrder.get(b) : 99;
            return ia - ib || String(a).localeCompare(String(b));
        });

        const usedRoles = new Set();
        const rows = [];
        let validCount = 0;
        let invalidCount = 0;

        nodeIds.forEach((v) => {
            const pv = colors[v] || 'default';
            const inRoleGraph = roleSet.has(pv);
            if (inRoleGraph) {
                usedRoles.add(pv);
            }

            const observedSet = new Set();
            const neighbors = adjG[v] || [];
            neighbors.forEach((u) => {
                observedSet.add(colors[u] || 'default');
            });

            const expectedSet = new Set(inRoleGraph ? (adjR[pv] || []) : []);

            const observed = sortRoles(Array.from(observedSet));
            const expected = sortRoles(Array.from(expectedSet));
            const forbidden = observed.filter((c) => !expectedSet.has(c));
            const missing = expected.filter((c) => !observedSet.has(c));

            const valid = inRoleGraph && forbidden.length === 0 && missing.length === 0;
            if (valid) validCount++;
            else invalidCount++;

            rows.push({
                vertex: v,
                role: pv,
                inRoleGraph: inRoleGraph,
                observed: observed,
                expected: expected,
                forbidden: forbidden,
                missing: missing,
                valid: valid
            });
        });

        // Identifica arestas/arcos em G que violam o homomorfismo ({p(u), p(v)} ∉ E_R)
        const forbiddenEdgeIds = [];
        edgesG.forEach((e) => {
            const ps = colors[e.source] || 'default';
            const pt = colors[e.target] || 'default';
            const allowedFromS = roleSet.has(ps) && (adjR[ps] || []).includes(pt);
            if (!roleSet.has(ps) || !roleSet.has(pt) || !allowedFromS) {
                forbiddenEdgeIds.push(e.id);
            }
        });

        const unusedRoles = roleIds.filter((r) => !usedRoles.has(r));
        const isLocallyValid = invalidCount === 0;
        const isSurjective = unusedRoles.length === 0;
        const isValid = nodeIds.length > 0 && roleIds.length > 0 && isLocallyValid && (!requireSurjective || isSurjective);

        return {
            isValid: isValid,
            isLocallyValid: isLocallyValid,
            isSurjective: isSurjective,
            requireSurjective: requireSurjective,
            unusedRoles: unusedRoles,
            forbiddenEdgeIds: forbiddenEdgeIds,
            rows: rows,
            validCount: validCount,
            invalidCount: invalidCount
        };
    }

    global.SGD.Verificadores.atribuicaoDePapeis = verificarAtribuicaoPapeis;
})(window);
