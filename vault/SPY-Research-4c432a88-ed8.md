# Research / SPY

[[Meridian]] [[SPY trend study]] [[SPY-Research-1ac0dcfa-3a5]] [[SPY-Research-bea63e89-bd5]] [[order_checks_error()]]

Context-size test: identify the single biggest risk in this desk and name the supporting evidence.

The refactoring focuses on isolating execution state management into BrokerExecutionState and BrokerOrderRecord to prevent order state leaks during exit operations. The no_reprice_when_order_is_young() guard prevents premature repricing, while paper_execution_creates_defined_risk_order() ensures test orders are tracked correctly without market impact.
