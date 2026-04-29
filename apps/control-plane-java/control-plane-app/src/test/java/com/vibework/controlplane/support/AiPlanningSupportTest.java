package com.vibework.controlplane.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import org.junit.jupiter.api.Test;

class AiPlanningSupportTest {

    @Test
    void buildsHtmlPlanningWhenPromptContainsHtmlKeyword() {
        AiPlanningSupport support = new AiPlanningSupport(new VibeWorkProperties(), new ObjectMapper());
        AiPlanningSupport.AiPlanning planning = support.build("请生成一个 html 页面");
        assertEquals("html_scaffold", planning.strategy());
        assertEquals("rule-based", planning.mode());
    }

    @Test
    void buildsReadmePlanningAsFallback() {
        AiPlanningSupport support = new AiPlanningSupport(new VibeWorkProperties(), new ObjectMapper());
        AiPlanningSupport.AiPlanning planning = support.build("do something");
        assertEquals("readme_seed", planning.strategy());
        assertEquals("rule-based", planning.mode());
    }
}
