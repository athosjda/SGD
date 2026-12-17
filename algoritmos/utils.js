/* ==========================================================================
   SGD — Utilitários Compartilhados dos Algoritmos (algoritmos/utils.js)
   Helpers puros usados pelos algoritmos em grafos e verificadores.
   ========================================================================== */

(function (global) {
    'use strict';

    global.SGD = global.SGD || {};
    global.SGD.Algoritmos = global.SGD.Algoritmos || {};
    global.SGD.Verificadores = global.SGD.Verificadores || {};

    function cloneObj(obj) {
        return Object.assign({}, obj);
    }

    function roundWeight(val) {
        return Math.round(val * 1e6) / 1e6;
    }

    function formatEdgeRef(u, v, isDirected) {
        return isDirected ? `$(${u} \\to ${v})$` : `$(${u}, ${v})$`;
    }

    function formatWeightSuffix(edgeId, options) {
        if (!options || !options.isWeighted || !edgeId || typeof options.getEdgeWeight !== 'function') {
            return '';
        }
        const w = options.getEdgeWeight(edgeId);
        if (w === undefined || w === null) return '';
        return ` ($w = ${w}$)`;
    }

    global.SGD.AlgoUtils = {
        cloneObj,
        roundWeight,
        formatEdgeRef,
        formatWeightSuffix
    };
})(window);
