// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "plain-reply",
  "description": "A plain text reply, streamed.",
  "steps": [
    {
      "userTurn": "Pour me a first round: welcome me to the bar in one short sentence."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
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
        "mcp_servers": [],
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
        "uuid": "6b2d5e77-72cd-42ac-a716-778999f3b4a8",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/21541.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T05:55:44.336Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "uuid": "e9e3ad41-787a-47d0-87b5-75841f5e19fc",
        "written_at": "2026-12-21T05:55:44.338Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMXhNdBcdhgtDBPxq1p",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19496,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19496
              },
              "output_tokens": 8,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "3eb28ea4-c517-4e3c-b863-7b80886c5c74",
        "ttft_ms": 734,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "a092ada7-880b-4567-ac32-ff3b4f9595c3",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": "Welcome to the bar"
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "7f206c5b-520c-4a39-ae0b-cb6a00b357b7",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": ", p"
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "35c091b9-e50d-4202-ab18-82d459029c33",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": "ull up a st"
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "284b8d59-efb1-46c8-b823-b5dd1d383e64",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": "ool and make"
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "675bd014-2ac3-4582-8644-e01dfd6b6be7",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": " yourself at home."
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "faab6b19-58e4-4c64-b7b0-31492521a985",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "text": " 🍻"
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "1ff54ec9-69b9-48ab-a612-e7ce0dea4a8b",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMXhNdBcdhgtDBPxq1p",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "Welcome to the bar, pull up a stool and make yourself at home. 🍻"
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19496,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19496
            },
            "output_tokens": 8,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "uuid": "8053914b-cf00-4335-a6b9-87bec6fc1912",
        "timestamp": "2026-12-21T05:55:45.529Z",
        "request_id": "req_011CiEMXhEC7tSpw7XtfTiGT"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "ce51fcd4-1401-4f34-9d37-acda66139be6",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
            "input_tokens": 2,
            "cache_creation_input_tokens": 19496,
            "cache_read_input_tokens": 13573,
            "output_tokens": 29,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 29,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19496,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19496
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "2ea38bfa-5e01-4bd1-852d-a8743f96c0fc",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "parent_tool_use_id": null,
        "uuid": "0bdf5f88-f018-4d22-9657-3e937bbee67e",
        "api_message_id": "msg_011CiEMXhNdBcdhgtDBPxq1p"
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
        "uuid": "d0579437-8e56-4786-aef9-5daf328f2a09",
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "written_at": "2026-12-21T05:55:45.537Z"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 1541,
        "stop_reason": "end_turn",
        "session_id": "67ed88da-914b-4788-874a-8e67c5f801fb",
        "total_cost_usd": 0.07976639999999999,
        "usage": {
          "input_tokens": 2,
          "cache_creation_input_tokens": 19496,
          "cache_read_input_tokens": 13573,
          "output_tokens": 29,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 19496,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 2,
              "output_tokens": 29,
              "cache_read_input_tokens": 13573,
              "cache_creation_input_tokens": 19496,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19496
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1221,
            "outputTokens": 18,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013110000000000002,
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
            "inputTokens": 2,
            "outputTokens": 29,
            "cacheReadInputTokens": 13573,
            "cacheCreationInputTokens": 19496,
            "webSearchRequests": 0,
            "costUSD": 0.07963529999999999,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 19496,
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
        "num_turns": 1,
        "subtype": "success",
        "api_error_status": null,
        "result": "Welcome to the bar, pull up a stool and make yourself at home. 🍻",
        "ttft_ms": 1206,
        "type": "result",
        "duration_ms": 1298,
        "uuid": "c676a88f-e3f8-4ee4-ad4c-cf85da790308",
        "begun_message_ids": [
          "msg_011CiEMXhNdBcdhgtDBPxq1p"
        ],
        "ttft_stream_ms": 842,
        "time_to_request_ms": 108,
        "first_content_frame_ms": 843,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1221,
            "outputTokens": 18,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013110000000000002,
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
            "inputTokens": 2,
            "outputTokens": 29,
            "cacheReadInputTokens": 13573,
            "cacheCreationInputTokens": 19496,
            "webSearchRequests": 0,
            "costUSD": 0.07963529999999999,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 19496,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T05:55:45.622Z"
      }
    }
  ]
});
