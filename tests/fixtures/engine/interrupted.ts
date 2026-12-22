// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "interrupted",
  "description": "A long streamed reply, stopped partway through.",
  "steps": [
    {
      "userTurn": "Write a 400-word story about a bartender in Chicago who only pours Malört."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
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
        "uuid": "0fae5cd6-eb1f-4734-8fb6-4e2adb4bd662",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/21952.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T05:55:58.212Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "4cfe35cf-d2d3-4fde-a8e8-bf3b7c4699c7",
        "written_at": "2026-12-21T05:55:58.213Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMYiTPZJA4NN2kCxAMe",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19497,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19497
              },
              "output_tokens": 4,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "99c1b02a-7537-4020-a2ea-44ebf394ac8f",
        "ttft_ms": 1115,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "thinking",
            "thinking": "",
            "signature": ""
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "edd369f4-c634-4e06-931a-2c62c0834c51",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 2,
        "estimated_tokens_delta": 2,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "eda210dd-77b8-4a6f-80d9-1e9beee20ef5"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": "I need",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "8ccae1a6-1221-4ca5-b96e-3c6059764b00",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 8,
        "estimated_tokens_delta": 6,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "35b7ea81-2a3c-444c-825a-7a0302ba87fa"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": " a 400-word story, so",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "802dfd0c-e190-4ad4-a148-7d2a8d2fcd06",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 11,
        "estimated_tokens_delta": 3,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "932a91db-0a7f-44d5-8361-046d695c6eed"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": " I'll just",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "d7cf6f78-47a7-4aa5-a86c-60d4be4bf341",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 18,
        "estimated_tokens_delta": 7,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "d39be19b-ed46-4c55-a5ad-db36dc05ac87"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": " write it and aim for rough",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "4d719056-180b-4160-8393-c588d3f1c56f",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 20,
        "estimated_tokens_delta": 2,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "a28c37ca-11dc-4a22-9d28-829c59bdaa49"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": "ly that",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "f7e8f748-1d64-4030-89a8-e31b7b18dd2e",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 22,
        "estimated_tokens_delta": 2,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "5bbf8e1b-7823-4b34-9313-89a709ca3074"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": " length.",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "8c7b5952-60c4-484f-8437-6ded408669a9",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 23,
        "estimated_tokens_delta": 1,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "077a0b76-5450-4425-bc7e-485e0e573d31"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "thinking_delta",
            "thinking": "\n\n",
            "estimated_tokens": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "9d26d687-e724-42ed-976c-4f2d75275583",
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "thinking_tokens",
        "estimated_tokens": 187,
        "estimated_tokens_delta": 164,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "e916df9f-df78-4c6a-a523-1fcdba726d1f"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "signature_delta",
            "signature": "CAQS4gUKEAgkGAI4AUIIdGhpbmtpbmcSDNgZYnhPw+xgBNFbexoMs/sc6c9mzcmreCWTIjAsPzK1s/wbD38AAqskukdrCy+UWW/OtAQ0cnP8HAQsTJRbW6itOFVEfvxc8CftJMsq/wQRWbueqV9SgfnKwdgyAM8VQXphbjiKb5/eIpe8fgclWmEPZX7/PZ3Svhnd4qAqpfev26N9jEseIx+QzihFJ5hoDTVEVg5Oa+QHnTACnPvit5P6OVL9SkilXhDBaLHBa0nudaGRChwwEnlbEzCjj9hZ9SOxKEG0xrP5BYbpsf4RCAPrP+ZNmo8Y6evcAP7OqOFeYLPYyFBaXXlKlHvMqkkJ4Ta1l/DqESltceBDDaNn/JI54292ylCDJEY7SjES+mWTSTKUEaKpD8Dnhwby85fd8+awHnTZMho/HhE02YwUaq4AJJNc4Md75gBjUo86L220iqaseWQ5C5D+BFbstoEit25tXis29pzj6uW9cdbU9iRCiZlIMz4ZAJOkrof0X/CWflJbBfhkhmcBgtJ3icSXBCwlzrMVYWS1+1aVY2mb0wh9YL4LDWoa3+qsweaX4HJzMxC9BuC9ZQzgGv7xQQyfzON7e4quno4RwhLmP7l5hBUyjgHSBb7d9IMfldg3uLo7ggLC8jp0Foa6ZhM35Oqo6aLizGdnCIYvp0ivdQeWT8qmtylJX4hgExYIZ/g6UHpWe4p8a554sC+jzyH5tzSY/yCTLKgTlkqHEFYAyXWhAJTogEod0YpCp2wJoAQGUE96AsfOwGUNaapl2+FN1c6yk4GHJOhSoV3rcN56RaerOtLMMEM2YEtpxmOjFjE19c11tcclPdNj1oozmAvw5bGMiA7yMpuE1eItq2Pq1oUDN6UcfHGiE/qAo4nD9Oc2RlN4p21m8WClJPYo/9Dshy79E17hkwuO+f6CKfv6QtuwZuIu/4yz2TrHC+DMEuIBjdi/wSKMaOjyxooYLIJtKaUYAQ=="
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "6af05f11-bb28-4756-997d-c8710f9a90f4",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMYiTPZJA4NN2kCxAMe",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "thinking",
              "thinking": "I need a 400-word story, so I'll just write it and aim for roughly that length.\n\n",
              "signature": "CAQS4gUKEAgkGAI4AUIIdGhpbmtpbmcSDNgZYnhPw+xgBNFbexoMs/sc6c9mzcmreCWTIjAsPzK1s/wbD38AAqskukdrCy+UWW/OtAQ0cnP8HAQsTJRbW6itOFVEfvxc8CftJMsq/wQRWbueqV9SgfnKwdgyAM8VQXphbjiKb5/eIpe8fgclWmEPZX7/PZ3Svhnd4qAqpfev26N9jEseIx+QzihFJ5hoDTVEVg5Oa+QHnTACnPvit5P6OVL9SkilXhDBaLHBa0nudaGRChwwEnlbEzCjj9hZ9SOxKEG0xrP5BYbpsf4RCAPrP+ZNmo8Y6evcAP7OqOFeYLPYyFBaXXlKlHvMqkkJ4Ta1l/DqESltceBDDaNn/JI54292ylCDJEY7SjES+mWTSTKUEaKpD8Dnhwby85fd8+awHnTZMho/HhE02YwUaq4AJJNc4Md75gBjUo86L220iqaseWQ5C5D+BFbstoEit25tXis29pzj6uW9cdbU9iRCiZlIMz4ZAJOkrof0X/CWflJbBfhkhmcBgtJ3icSXBCwlzrMVYWS1+1aVY2mb0wh9YL4LDWoa3+qsweaX4HJzMxC9BuC9ZQzgGv7xQQyfzON7e4quno4RwhLmP7l5hBUyjgHSBb7d9IMfldg3uLo7ggLC8jp0Foa6ZhM35Oqo6aLizGdnCIYvp0ivdQeWT8qmtylJX4hgExYIZ/g6UHpWe4p8a554sC+jzyH5tzSY/yCTLKgTlkqHEFYAyXWhAJTogEod0YpCp2wJoAQGUE96AsfOwGUNaapl2+FN1c6yk4GHJOhSoV3rcN56RaerOtLMMEM2YEtpxmOjFjE19c11tcclPdNj1oozmAvw5bGMiA7yMpuE1eItq2Pq1oUDN6UcfHGiE/qAo4nD9Oc2RlN4p21m8WClJPYo/9Dshy79E17hkwuO+f6CKfv6QtuwZuIu/4yz2TrHC+DMEuIBjdi/wSKMaOjyxooYLIJtKaUYAQ=="
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19497,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19497
            },
            "output_tokens": 4,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "7bc867e1-e7f4-4f89-8856-7b79efd8de72",
        "timestamp": "2026-12-21T05:56:00.173Z",
        "request_id": "req_011CiEMYiJxaUvVVMyx1g9v2",
        "thinking_duration_ms": 796,
        "thinking_display": "summarized"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "8be8194d-4d86-4551-a82e-160ea4f0c253",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 1,
          "content_block": {
            "type": "text",
            "text": ""
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "f54bf8ee-331d-4ddb-a2e4-0bcab05d4215",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "**The Last Call"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "0b7e5f05-7ab7-4ce5-9dcc-3905808e5b59",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " at"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "30fc33b4-b56c-490a-9277-6ebfb9ed7fe4",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " D"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "a53994c3-cc95-4418-99ab-e859eaf34e9a",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ut"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "ad462ec0-24bf-4036-aa18-c006251c46a1",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ch's"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "e8bc7130-8dc0-4471-8fe1-bc01c80e37d0",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "**\n\nD"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "e0afc14d-5619-4ee3-95e4-ac727240fab9",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "utch's had"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "62494189-8dab-4bb7-bd55-f6c37dd58609",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " one"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "67e1a4ff-304e-47eb-ac49-f9d5d5cf318e",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " b"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "9d0f2574-135c-4783-9365-bb318b6141dc",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ottle beh"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "c21ef1ad-dbcd-428e-aeba-a35eb5e09bb1",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ind the b"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "322ba8de-41ff-46fe-8c35-b916ea5c8f75",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ar, and Wal"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "e476329e-ddeb-4656-97f1-7891a0d27d16",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "t"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "815ba3d7-5962-42b4-8148-cda0dd8a332f",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " K"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "986d93ff-a9c2-4dc3-91cd-6d7249c108e7",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "owalcz"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "2df5a286-eda9-48c3-a1bb-92e444ea74cc",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "yk had po"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "196932b5-baf5-4901-8cc0-377255556b20",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "ured from"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "ae0f084c-b7c2-4128-8ebd-120890b1c8eb",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "interrupt": true
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": " it for th"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "90597878-b0ac-4495-a0a0-e35857a22d7c",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 1,
          "delta": {
            "type": "text_delta",
            "text": "irty-one"
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "7f996af3-8f03-46b7-abc9-0617edbfaae2",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMYiTPZJA4NN2kCxAMe",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "**The Last Call at Dutch's**\n\nDutch's had one bottle behind the bar, and Walt Kowalczyk had poured from it for thirty-one"
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19497,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19497
            },
            "output_tokens": 4,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "e67df176-71d5-4a2f-8b8d-a76a5e912b61",
        "timestamp": "2026-12-21T05:56:00.181Z",
        "request_id": "req_011CiEMYiJxaUvVVMyx1g9v2",
        "aborted": true
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 1
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "c1ec204e-7e02-48cd-aee2-2ec722eb30ca",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "context_management": null,
          "delta": {
            "container": null,
            "stop_details": null,
            "stop_reason": null,
            "stop_sequence": null
          },
          "usage": {
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "cache_creation_input_tokens": 19497,
            "cache_read_input_tokens": 13573,
            "input_tokens": 2,
            "iterations": [],
            "output_tokens": 4,
            "server_tool_use": {
              "web_search_requests": 0,
              "web_fetch_requests": 0
            },
            "fallback_credit": null
          }
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "afec1cd4-80ad-4e53-ac60-ceb0db648997",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "parent_tool_use_id": null,
        "uuid": "3889998e-1459-4feb-baac-c31166fd66fc",
        "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe",
        "abandoned_blocks": {
          "api_message_id": "msg_011CiEMYiTPZJA4NN2kCxAMe",
          "from_block_index": 2
        }
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "type": "text",
              "text": "[Request interrupted by user]"
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "uuid": "37afd489-063d-44b6-a338-c1f417233665",
        "timestamp": "2026-12-21T05:56:00.182Z"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 478,
        "stop_reason": null,
        "session_id": "471c3080-c480-4339-bb4c-6067ff58be23",
        "total_cost_usd": 0.08175370000000001,
        "usage": {
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "input_tokens": 0,
          "cache_creation_input_tokens": 0,
          "cache_read_input_tokens": 0,
          "output_tokens": 0,
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 0,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "",
          "iterations": [],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1224,
            "outputTokens": 24,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013440000000000001,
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
            "outputTokens": 227,
            "cacheReadInputTokens": 13573,
            "cacheCreationInputTokens": 19497,
            "webSearchRequests": 0,
            "costUSD": 0.0816193,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 19497,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "permission_denials": [],
        "terminal_reason": "aborted_streaming",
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
        "is_error": true,
        "num_turns": 2,
        "subtype": "error_during_execution",
        "errors": [
          "[ede_diagnostic] result_type=user last_content_type=n/a stop_reason=null"
        ],
        "type": "result",
        "duration_ms": 1983,
        "uuid": "1b37f3f5-59c2-47c4-9210-106917e020a4",
        "begun_message_ids": [
          "msg_011CiEMYiTPZJA4NN2kCxAMe"
        ],
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1224,
            "outputTokens": 24,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013440000000000001,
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
            "outputTokens": 227,
            "cacheReadInputTokens": 13573,
            "cacheCreationInputTokens": 19497,
            "webSearchRequests": 0,
            "costUSD": 0.0816193,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 19497,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T05:56:00.184Z"
      }
    }
  ]
});
