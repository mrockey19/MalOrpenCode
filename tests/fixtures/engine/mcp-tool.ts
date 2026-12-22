// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "mcp-tool",
  "description": "A call to a local MCP server's tool.",
  "steps": [
    {
      "userTurn": "Use the bar MCP server's pour tool to pour a Malört, then tell me what it returned."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "tools": [
          "AskUserQuestion",
          "Bash",
          "CronCreate",
          "CronDelete",
          "CronList",
          "Edit",
          "EnterPlanMode",
          "EnterWorktree",
          "ExitPlanMode",
          "ExitWorktree",
          "ListAgents",
          "Monitor",
          "NotebookEdit",
          "PushNotification",
          "Read",
          "RemoteTrigger",
          "ReportFindings",
          "ScheduleWakeup",
          "SendMessage",
          "Skill",
          "TaskStop",
          "ToolSearch",
          "WebSearch",
          "Workflow",
          "Write"
        ],
        "mcp_servers": [
          {
            "name": "bar",
            "status": "pending",
            "source": "project"
          }
        ],
        "model": "claude-sonnet-5-5",
        "permissionMode": "default",
        "slash_commands": [
          "compact",
          "context",
          "cost",
          "example-skill"
        ],
        "terminal_slash_commands": [
          "doctor",
          "color",
          "focus",
          "reload-plugins"
        ],
        "apiKeySource": "none",
        "claude_code_version": "2.1.353",
        "output_style": "default",
        "agents": [
          "general-purpose",
          "Explore",
          "Plan"
        ],
        "skills": [
          "example-skill"
        ],
        "plugins": [],
        "capabilities": [
          "interrupt_receipt_v1",
          "interrupt_cancel_queued_v1",
          "interrupt_send_now_v1",
          "interrupt_requeue_taken_v1",
          "msg_lifecycle_v1",
          "request_marker_lists_v1",
          "ask_user_question_unanswered_v1",
          "lifecycle_wakeup_source_v1",
          "sdk_mcp_tools_list_changed",
          "sdk_mcp_manifests",
          "mcp_read_resource_v1",
          "mcp_tool_ui_meta_v1",
          "ui_surface_v1",
          "mcp_call_result_not_for_model_v1",
          "mcp_call_soft_error_result_v1",
          "mcp_call_check_permissions_v1",
          "voice_call_talk_line_v1",
          "voice_call_talk_line_v1:next",
          "withdrawn_files_note_v2",
          "withdrawn_tools_v1",
          "file_attachments_keep_existing_v1",
          "ui_pane_widget_v1",
          "reload_plugins_refuse_if_busy_v1",
          "get_usage_detached_v1",
          "ask_remote_control_permission_v1",
          "mcp_set_servers_starts_in_v1",
          "rewind_replaces_restart_v1",
          "rewind_replaces_restart_v2",
          "rewind_refuse_if_open_elsewhere_v1",
          "draft_activity_no_model_request_v1",
          "lifecycle_idle_v1",
          "comment_images_v1",
          "rewind_if_unanswered_v1",
          "send_to_project_menu_v1"
        ],
        "analytics_disabled": false,
        "product_feedback_disabled": false,
        "served_by_anthropic": true,
        "uuid": "b39acb6e-eaef-424f-8c31-a892e65afb97",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/22092.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T05:56:09.598Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "384365d3-3413-4917-bf71-12e5e9fb0f5b",
        "written_at": "2026-12-21T05:56:09.600Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMZacNzvs629Tf1DreN",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19511,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19511
              },
              "output_tokens": 25,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "6d2f9ef9-d1d0-4ad4-a8af-d3f4231f32ec",
        "ttft_ms": 1223,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "tool_use",
            "id": "toolu_01EJfYS9hPguK7cgB95Y4DoK",
            "name": "ToolSearch",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "d4f072a2-6e93-48a9-a5f3-32dfed93e9cc",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": ""
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "4e52cc18-fc74-456f-ba23-b3ebb9074172",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "{\"query\": \"bar p"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "24b7e7f1-d8ce-4108-8a62-2d0921817878",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "our"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "a65a1ca2-41f3-4edb-8816-6a8349a474f2",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "\"}"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "d57709bf-fd53-4ade-82ac-56e0650645f7",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMZacNzvs629Tf1DreN",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_01EJfYS9hPguK7cgB95Y4DoK",
              "name": "ToolSearch",
              "input": {
                "query": "bar pour"
              },
              "caller": {
                "type": "direct"
              }
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19511,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19511
            },
            "output_tokens": 25,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "c55a2fe8-27b8-497c-863b-79ec9ac09830",
        "timestamp": "2026-12-21T05:56:11.496Z",
        "request_id": "req_011CiEMZaUSnCW22h63t2vnP",
        "wire_tool_inputs": {
          "toolu_01EJfYS9hPguK7cgB95Y4DoK": {
            "query": "bar pour"
          }
        }
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "82bfeca4-6560-4962-bd28-66972a3d9d2e",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "type": "tool_result",
              "tool_use_id": "toolu_01EJfYS9hPguK7cgB95Y4DoK",
              "content": [
                {
                  "type": "tool_reference",
                  "tool_name": "mcp__bar__pour"
                }
              ]
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "981b0459-1497-4f29-956b-861ff0b0ce8a",
        "timestamp": "2026-12-21T05:56:11.509Z",
        "tool_use_result": {
          "matches": [
            "mcp__bar__pour"
          ],
          "query": "bar pour",
          "total_deferred_tools": 456
        },
        "tool_result_meta": [
          {
            "id": "toolu_01EJfYS9hPguK7cgB95Y4DoK",
            "permission_decision": {
              "decision": "accept",
              "source": "config"
            }
          }
        ]
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "delta": {
            "stop_reason": "tool_use",
            "stop_sequence": null,
            "stop_details": null,
            "container": null
          },
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19511,
            "cache_read_input_tokens": 13573,
            "output_tokens": 53,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 53,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19511,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19511
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "d3ae5e4a-1103-4991-87ea-83b468ea1e53",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "82fdfd02-ca7e-4878-bf62-39f4fb06ed9c",
        "api_message_id": "msg_011CiEMZacNzvs629Tf1DreN"
      }
    },
    {
      "sdk": {
        "type": "rate_limit_event",
        "rate_limit_info": {
          "status": "allowed",
          "resetsAt": 1798261200,
          "rateLimitType": "seven_day",
          "overageStatus": "rejected",
          "overageDisabledReason": "org_level_disabled",
          "isUsingOverage": false,
          "unifiedWindows": {
            "seven_day": {
              "utilization": 0.2,
              "resetsAt": 1798261200,
              "status": "allowed"
            }
          },
          "usageScopes": {
            "others": {
              "264d05e766ec": {
                "utilization": 0,
                "resets_at": 1798261200,
                "at_limit": false
              }
            }
          }
        },
        "uuid": "336a76b4-c76a-4ccb-95e9-19853618b64b",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "written_at": "2026-12-21T05:56:11.511Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "788e1399-b6f7-40de-8e94-115eec0d0f77",
        "written_at": "2026-12-21T05:56:11.516Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMZh4aYLgkarYD4C3hL",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19876,
              "cache_read_input_tokens": 33084,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19876
              },
              "output_tokens": 24,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "e550835d-a494-40a8-9c47-5c68f3e6bd6d",
        "ttft_ms": 1235,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "tool_use",
            "id": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
            "name": "mcp__bar__pour",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "06b69693-7884-4a0d-93fb-5570722115a4",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": ""
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "4e534020-94c3-4aff-a898-d9c9af7c224f",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "{\"drink\": \"Malört"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "5c15183f-6c45-4c6f-9b1c-a6b00bf2ded9",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "\"}"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "0375236e-22d2-4fa4-b176-39ff9e2bf56a",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMZh4aYLgkarYD4C3hL",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
              "name": "mcp__bar__pour",
              "input": {
                "drink": "Malört"
              },
              "caller": {
                "type": "direct"
              }
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19876,
            "cache_read_input_tokens": 33084,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19876
            },
            "output_tokens": 24,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "72bda8b3-6a04-46f6-8a37-9dd1fdbb4279",
        "timestamp": "2026-12-21T05:56:12.915Z",
        "request_id": "req_011CiEMZgsAk3oFrTsHGGF2y",
        "wire_tool_inputs": {
          "toolu_01DQ56nCPEw2q9yMjnQGcMoF": {
            "drink": "Malört"
          }
        },
        "tool_use_meta": [
          {
            "id": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
            "display_name": "Pour",
            "server_display_name": "bar",
            "tool_name": "pour"
          }
        ]
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "1b969261-77ae-4e29-b24b-9754659ac36f",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "permission": {
        "toolName": "mcp__bar__pour",
        "input": {
          "drink": "Malört"
        },
        "toolUseID": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
        "requestId": "82448a3e-4c7b-46c9-8df9-4e866ff244b8",
        "suggestions": [
          {
            "type": "addRules",
            "rules": [
              {
                "toolName": "mcp__bar__pour"
              }
            ],
            "behavior": "allow",
            "destination": "localSettings"
          }
        ],
        "recordedDecision": "allow"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "tool_use_id": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
              "type": "tool_result",
              "content": [
                {
                  "type": "text",
                  "text": "Poured one Malört, neat."
                }
              ]
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "251c8c2a-e2e0-4f5d-9718-16e1315edb43",
        "timestamp": "2026-12-21T05:56:12.928Z",
        "tool_use_result": [
          {
            "type": "text",
            "text": "Poured one Malört, neat."
          }
        ],
        "tool_result_meta": [
          {
            "id": "toolu_01DQ56nCPEw2q9yMjnQGcMoF",
            "permission_decision": {
              "decision": "accept",
              "source": "user_temporary"
            }
          }
        ]
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "delta": {
            "stop_reason": "tool_use",
            "stop_sequence": null,
            "stop_details": null,
            "container": null
          },
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19876,
            "cache_read_input_tokens": 33084,
            "output_tokens": 56,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 56,
                "cache_read_input_tokens": 33084,
                "cache_creation_input_tokens": 19876,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19876
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "5a06a5fe-6c8a-4e5d-868e-5ae1933a6cdd",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "2a517dff-8b24-4c51-88f8-e99c0f319805",
        "api_message_id": "msg_011CiEMZh4aYLgkarYD4C3hL"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "13caac16-4658-4b4d-9876-988392d62f1e",
        "written_at": "2026-12-21T05:56:12.937Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMZo5E9jVYkQWjw91zd",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 1,
              "cache_creation_input_tokens": 1861,
              "cache_read_input_tokens": 52960,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 1861
              },
              "output_tokens": 29,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "4505cb0a-b587-4d12-a5bb-ee7f3a87e138",
        "ttft_ms": 676,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "text",
            "text": ""
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "1145760a-824c-4d5c-90a2-fa66fdeaaa0d",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "The bar's"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "70cf8950-68a3-4dc8-941d-4b05c23a6e1b",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": " `pour` tool returned"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "5b42cb39-2f56-40d3-ab2a-678d3e44040b",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": ": **"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "03fa91fa-eac7-47f6-8556-ed79408670b6",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "\""
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "ab041800-321a-4ab9-8189-f79a68adba76",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "Poured one Malört,"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "95eed3dd-bbac-4484-ac23-a625db39a3cc",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": " neat.\"**"
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "7feb2f4c-4e62-475c-843a-57e018d59b6e",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMZo5E9jVYkQWjw91zd",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "The bar's `pour` tool returned: **\"Poured one Malört, neat.\"**"
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 1,
            "cache_creation_input_tokens": 1861,
            "cache_read_input_tokens": 52960,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 1861
            },
            "output_tokens": 29,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "uuid": "d830637d-85dd-449b-984b-71f91b3df97b",
        "timestamp": "2026-12-21T05:56:13.618Z",
        "request_id": "req_011CiEMZnvo5zg6QrScNPC8g"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "41f1c7fd-a737-4ff6-8918-47ce81911d22",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "delta": {
            "stop_reason": "end_turn",
            "stop_sequence": null,
            "stop_details": null,
            "container": null
          },
          "usage": {
            "input_tokens": 1,
            "cache_creation_input_tokens": 1861,
            "cache_read_input_tokens": 52960,
            "output_tokens": 29,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 1,
                "output_tokens": 29,
                "cache_read_input_tokens": 52960,
                "cache_creation_input_tokens": 1861,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 1861
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "2fe7373d-a242-4b1a-a7f8-8e0ce27fe1fd",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "parent_tool_use_id": null,
        "uuid": "6efb8f51-1f55-45cc-9362-c6e3b0d62d63",
        "api_message_id": "msg_011CiEMZo5E9jVYkQWjw91zd"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 4119,
        "stop_reason": "end_turn",
        "session_id": "1c5afa08-75ce-4665-9abe-f94b0bdec339",
        "total_cost_usd": 0.1764761,
        "usage": {
          "input_tokens": 5,
          "cache_creation_input_tokens": 41248,
          "cache_read_input_tokens": 99617,
          "output_tokens": 138,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 41248,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 1,
              "output_tokens": 29,
              "cache_read_input_tokens": 52960,
              "cache_creation_input_tokens": 1861,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 1861
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1229,
            "outputTokens": 19,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013240000000000002,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 0,
            "canonicalModel": "claude-haiku-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          },
          "claude-sonnet-5-5": {
            "inputTokens": 5,
            "outputTokens": 138,
            "cacheReadInputTokens": 99617,
            "cacheCreationInputTokens": 41248,
            "webSearchRequests": 0,
            "costUSD": 0.1763437,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 41248,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "permission_denials": [],
        "terminal_reason": "completed",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "subagent_stats": {
          "spawned": 0,
          "requested": {
            "background": 0,
            "foreground": 0,
            "unset": 0
          },
          "started_in_background": 0,
          "max_depth": 0,
          "spawned_by_subagents": 0,
          "completed": 0,
          "failed": 0,
          "killed": {
            "parent": 0,
            "user": 0,
            "system": 0
          },
          "refused": {
            "depth_limit": 0,
            "concurrency_limit": 0,
            "budget": 0
          },
          "by_type": {}
        },
        "safety_stops": 0,
        "is_error": false,
        "num_turns": 3,
        "subtype": "success",
        "api_error_status": null,
        "result": "The bar's `pour` tool returned: **\"Poured one Malört, neat.\"**",
        "ttft_ms": 1912,
        "type": "result",
        "duration_ms": 4136,
        "uuid": "fae50332-c3e3-4e13-917c-9011a8206f33",
        "begun_message_ids": [
          "msg_011CiEMZacNzvs629Tf1DreN",
          "msg_011CiEMZh4aYLgkarYD4C3hL",
          "msg_011CiEMZo5E9jVYkQWjw91zd"
        ],
        "ttft_stream_ms": 1618,
        "time_to_request_ms": 395,
        "first_content_frame_ms": 1619,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1229,
            "outputTokens": 19,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013240000000000002,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 0,
            "canonicalModel": "claude-haiku-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          },
          "claude-sonnet-5-5": {
            "inputTokens": 5,
            "outputTokens": 138,
            "cacheReadInputTokens": 99617,
            "cacheCreationInputTokens": 41248,
            "webSearchRequests": 0,
            "costUSD": 0.1763437,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 41248,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T05:56:13.721Z"
      }
    }
  ]
});
