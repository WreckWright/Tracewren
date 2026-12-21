"use client";

import { Box, Grid, Group, Paper, Stack, Text } from "@mantine/core";

/** Three supporting sub-cards. Moved verbatim from WorkBehindSection (1 kLoC ceiling). */
export function WorkBehindSupportCards() {
  return (
    <>
        <Grid gap={{ base: "md", md: "lg" }}>
          {/* Card 1: Program Scope with Standardized Card Padding */}
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Paper
              className="standard-card-padding"
              withBorder
              style={{
                padding: "clamp(12px, 2.5vw, 16px) clamp(10px, 2.5vw, 16px) 12px clamp(10px, 2.5vw, 16px)",
                borderRadius: "12px",
                backgroundColor: "var(--surface-card, #FFFFFF)",
                borderColor: "var(--border-subtle, #E5E2DA)",
                height: "100%",
                boxShadow: "0 1px 3px rgba(24, 28, 25, 0.04)",
              }}
            >
              <Stack gap="sm">
                <Text
                  fw={700}
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "0.98rem",
                    color: "var(--text-primary)",
                  }}
                >
                  Program scope
                </Text>
                <Text
                  size="xs"
                  style={{
                    color: "var(--text-secondary)",
                    lineHeight: 1.45,
                  }}
                >
                  Define which systems and assets are in scope for reporting.
                </Text>

                <Box
                  pt="xs"
                  style={{
                    borderTop: "1px solid var(--border-subtle, #E5E2DA)",
                  }}
                >
                  <Stack gap={8}>
                    {[
                      { name: "Northstar Labs", status: "Active" },
                      { name: "Atlas App", status: "Active" },
                      { name: "Helix Services", status: "Active" },
                    ].map((item) => (
                      <Group
                        key={item.name}
                        justify="space-between"
                        wrap="nowrap"
                      >
                        <Text
                          size="xs"
                          fw={500}
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.name}
                        </Text>
                        <span
                          className="status-badge-active"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            lineHeight: 1,
                            color: "var(--badge-success-text, #175C34)",
                          }}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: "50%",
                              backgroundColor: "#10B981",
                              flexShrink: 0,
                              display: "inline-block",
                            }}
                            aria-hidden="true"
                          />
                          <span
                            style={{
                              display: "inline-block",
                              lineHeight: 1,
                              transform: "translateY(0.5px)",
                              color: "var(--badge-success-text, #175C34)",
                            }}
                          >
                            {item.status}
                          </span>
                        </span>
                      </Group>
                    ))}
                  </Stack>
                </Box>
              </Stack>
            </Paper>
          </Grid.Col>

          {/* Card 2: Report Evidence with Standardized Card Padding */}
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Paper
              className="standard-card-padding"
              withBorder
              style={{
                padding: "clamp(12px, 2.5vw, 16px) clamp(10px, 2.5vw, 16px) 10px clamp(10px, 2.5vw, 16px)",
                borderRadius: "12px",
                backgroundColor: "var(--surface-card, #FFFFFF)",
                borderColor: "var(--border-subtle, #E5E2DA)",
                height: "100%",
                boxShadow: "0 1px 3px rgba(24, 28, 25, 0.04)",
              }}
            >
              <Stack gap="sm">
                <Text
                  fw={700}
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "0.98rem",
                    color: "var(--text-primary)",
                  }}
                >
                  Report evidence
                </Text>
                <Text
                  size="xs"
                  style={{
                    color: "var(--text-secondary)",
                    lineHeight: 1.45,
                  }}
                >
                  Review the files and details that demonstrate the issue.
                </Text>

                <Box
                  pt="xs"
                  style={{
                    borderTop: "1px solid var(--border-subtle, #E5E2DA)",
                  }}
                >
                  <Stack gap={8}>
                    {[
                      {
                        name: "evidence-request.txt",
                        size: "4 KB · text/plain",
                        href: "/evidence-request.txt",
                      },
                      {
                        name: "response-comparison.txt",
                        size: "2 KB · text/plain",
                        href: "/response-comparison.txt",
                      },
                    ].map((file) => (
                      <a
                        key={file.name}
                        href={file.href}
                        download={file.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="interactive-file-row"
                      >
                        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{
                              color: "var(--text-muted)",
                              flexShrink: 0,
                            }}
                            aria-hidden="true"
                          >
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                          </svg>
                          <Box style={{ minWidth: 0 }}>
                            <Text
                              size="xs"
                              fw={600}
                              style={{
                                color: "var(--text-primary)",
                                fontFamily: "var(--font-mono)",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {file.name}
                            </Text>
                            <Text
                              size="xs"
                              style={{
                                color: "var(--text-muted)",
                                fontSize: "0.68rem",
                              }}
                            >
                              {file.size}
                            </Text>
                          </Box>
                        </Group>

                        <span
                          className="download-icon-pill"
                          title={`Download ${file.name}`}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                        </span>
                      </a>
                    ))}
                  </Stack>
                </Box>
              </Stack>
            </Paper>
          </Grid.Col>

          {/* Card 3: Verification Record with Standardized Card Padding */}
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Paper
              className="standard-card-padding"
              withBorder
              style={{
                padding: "clamp(12px, 2.5vw, 16px) clamp(10px, 2.5vw, 16px) 10px clamp(10px, 2.5vw, 16px)",
                borderRadius: "12px",
                backgroundColor: "var(--surface-card, #FFFFFF)",
                borderColor: "var(--border-subtle, #E5E2DA)",
                height: "100%",
                boxShadow: "0 1px 3px rgba(24, 28, 25, 0.04)",
              }}
            >
              <Stack gap="sm">
                <Text
                  fw={700}
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "0.98rem",
                    color: "var(--text-primary)",
                  }}
                >
                  Verification record
                </Text>
                <Text
                  size="xs"
                  style={{
                    color: "var(--text-secondary)",
                    lineHeight: 1.45,
                  }}
                >
                  Follow the remediation, retest request, and current status in
                  one place.
                </Text>

                <Box
                  pt="xs"
                  style={{
                    borderTop: "1px solid var(--border-subtle, #E5E2DA)",
                  }}
                >
                  <Stack gap={8}>
                    <Group gap={8} wrap="nowrap" align="center">
                      <Box
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: "50%",
                          backgroundColor: "#10B981",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </Box>
                      <Box>
                        <Text
                          size="xs"
                          fw={600}
                          style={{ color: "var(--text-primary)" }}
                        >
                          Fix deployed to production (v0.8.4)
                        </Text>
                        <Text
                          size="xs"
                          style={{
                            color: "var(--text-muted)",
                            fontSize: "0.68rem",
                          }}
                        >
                          by Sarah Chen · 19 Oct 2026
                        </Text>
                      </Box>
                    </Group>

                    <Group gap={8} wrap="nowrap" align="center">
                      <Box
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: "50%",
                          backgroundColor: "#0284C7",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                      </Box>
                      <Box>
                        <Text
                          size="xs"
                          fw={600}
                          style={{ color: "var(--text-primary)" }}
                        >
                          Retest pending
                        </Text>
                        <Text
                          size="xs"
                          style={{
                            color: "var(--text-muted)",
                            fontSize: "0.68rem",
                          }}
                        >
                          Waiting for researcher retest outcome
                        </Text>
                      </Box>
                    </Group>
                  </Stack>
                </Box>
              </Stack>
            </Paper>
          </Grid.Col>
        </Grid>
    </>
  );
}
